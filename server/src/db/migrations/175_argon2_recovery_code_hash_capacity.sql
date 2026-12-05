-- Migration: 175_argon2_recovery_code_hash_capacity
-- Description: Allow salted Argon2id recovery-code hashes while preserving issued codes

ALTER TABLE mfa_recovery_codes
  ALTER COLUMN code_hash TYPE VARCHAR(255);
