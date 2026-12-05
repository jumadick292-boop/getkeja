# Production JWT key configuration

The API signs access and refresh tokens with RS256. Production startup requires both `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`; they must be a matching RSA pair of at least 2048 bits. Startup rejects missing, partial, malformed, unsupported, weak, or mismatched keys. Local development and tests may omit both variables, which enables ephemeral process-local keys; this mode is not suitable for production.

Provision one persistent pair through the deployment's approved secret manager. Store the private and public PEM values as `JWT_PRIVATE_KEY` and `JWT_PUBLIC_KEY`, and inject the same pair into every production instance. PEM headers and footers must be preserved. Secret managers may provide literal newlines or escaped `\\n` sequences; the application normalizes escaped newlines. Never commit the private key or include it in logs, diagnostics, or reports.

This release does not implement JWT key IDs or multiple verification keys. `JWT_KEY_ROTATION_ENABLED` does not activate rotation. Do not replace an existing production key as part of this change: replacing it invalidates tokens signed by the previous key. Provisioning or changing production secrets and any future rotation plan must be coordinated with the deployment owner.
