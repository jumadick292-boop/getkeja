# MFA recovery-code security

New MFA recovery-code sets contain ten independently generated codes. Each code
has 16 characters selected uniformly with Node's `crypto.randomInt` from the
unambiguous Base32 alphabet `A-Z` and `2-7`, grouped as `8-8` for readability.
That provides 80 bits per code before formatting. Codes are independent of
account data and are returned only once when the set is created or regenerated.

The backend stores Argon2id hashes with a unique salt, 19 MiB memory cost, two
iterations, and one lane. Hashes are never returned by recovery-code APIs.
Verification checks only the requesting user's unused rows, requires the row's
MFA method to match, and consumes a match with one conditional database update
(`used_at IS NULL`). Concurrent requests can therefore consume one row at most
once. Failed checks leave valid codes available. MFA challenge attempt limits
and the existing IP rate limiter continue to apply.

## Legacy set migration policy

Migration `175_argon2_recovery_code_hash_capacity.sql` expands the hash column
from 64 to 255 characters without deleting or rewriting existing records. A
64-character hex digest identifies a legacy SHA-256 row; modern hashes use the
`$argon2id$` encoding. The status endpoint counts unused legacy rows for the
active recovery method and returns only the count, never the hashes.

For a deployment inventory, operators can run this aggregate query in a
read-only database session. It reports only hash classes and usage counts:

```sql
SELECT
  CASE
    WHEN code_hash ~ '^[a-fA-F0-9]{64}$' THEN 'legacy_sha256'
    WHEN code_hash LIKE '$argon2id$%' THEN 'argon2id'
    ELSE 'unknown_format'
  END AS hash_class,
  (used_at IS NULL) AS unused,
  COUNT(*) AS records
FROM mfa_recovery_codes
GROUP BY hash_class, unused
ORDER BY hash_class, unused;
```

The repository history shows legacy codes were 10 Base32 characters selected
with `Math.random()` and normalized before unsalted SHA-256 hashing. Their
alphabet implies 50 nominal bits, but the non-cryptographic PRNG means their
actual unpredictability cannot be established. The schema has `created_at` but
no expiry metadata. Legacy codes therefore remain accepted, with the existing
MFA attempt limit, login IP rate limiter, generic invalid-code response, and
user/method-scoped atomic consumption. There is no automatic expiration date:
silently invalidating codes risks locking out users with no other recovery
factor. Renewal is user initiated after the normal successful MFA session and
requires an unused recovery code. The Flutter security page warns when unused
legacy hashes remain and explains that they have not been upgraded.
Operators should review aggregate counts quarterly; there is no forced expiry
date, and compatibility remains until the legacy rows are consumed or replaced.

Regeneration verifies the submitted code without consuming it first, prepares
the new Argon2id set, then locks and consumes the proof code while invalidating
the old set, inserting the new set, and updating method metadata in one
transaction. If any database write fails, rollback preserves the old set. Once
the transaction succeeds, old codes stop working and the new plaintext is
returned once. The legacy count becomes zero after replacement. There is no
hard retirement date; operators can review the aggregate legacy count and
revisit the policy when it reaches zero. Existing records cannot be upgraded
offline because plaintext codes are not stored.

Argon2id parameters for new rows are 19 MiB memory, two iterations, one lane,
and a 32-byte output. The library generates a unique random salt per hash.
Migration 175 is an additive column-width change. There is no safe downgrade to
64 characters after Argon2id hashes have been written; a rollback would need to
retain the wider column or migrate every active set first.

The Flutter app displays the returned set in the secure-save dialog, requires
the user to confirm saving, does not persist the codes, and describes each code
as single-use. English and Swahili renewal warnings explain the legacy status
without claiming the old hashes have already been upgraded. New input accepts
the unambiguous alphabet and supports legacy code lengths during the transition.
