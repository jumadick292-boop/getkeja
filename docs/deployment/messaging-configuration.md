# Production email and SMS configuration

`server/src/main.ts` loads and validates the full environment before initializing
the HTTP server or workers. Production cannot use the development console
providers. Provider secrets belong in the deployment platform's secret manager;
never put them in `.env.example`, a container image, or committed files.

## Email

Production email is required because signup verification, email OTP login,
password recovery, and email MFA are part of the supported authentication
flows. Configure:

| Variable | Required | Secret |
| --- | --- | --- |
| `EMAIL_PROVIDER` | `sendgrid` or `mailgun` | No |
| `EMAIL_FROM_ADDRESS` | Verified sender email | No |
| `EMAIL_FROM_NAME` | Display name | No |
| `EMAIL_BASE_URL` | HTTPS app/web URL used in verification links | No |
| `SENDGRID_API_KEY` | When using SendGrid | Yes |
| `MAILGUN_API_KEY` | When using Mailgun | Yes |
| `MAILGUN_DOMAIN` | Verified Mailgun sending domain | No |

AWS SES is listed in legacy configuration but its adapter is not implemented;
production startup rejects it. Verify the selected provider account, sender
domain, DNS authentication records, and account sending limits in that provider
before enabling production traffic.

## SMS

Select one provider and supply its credentials and sender:

| Provider | Variables | Secret values |
| --- | --- | --- |
| Twilio | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `SMS_FROM_NUMBER` | Account SID and auth token |
| Africa's Talking | `AFRICASTALKING_API_KEY`, `AFRICASTALKING_USERNAME`, `AFRICASTALKING_FROM_NUMBER` or `SMS_FROM_NUMBER` | API key |
| Vonage | `VONAGE_API_KEY`, `VONAGE_API_SECRET`, `VONAGE_FROM_NUMBER` or `SMS_FROM_NUMBER` | API secret; treat API key as restricted credential too |

`AFRICASTALKING_USERNAME=sandbox` is rejected in production. If the product is
intentionally running without SMS, explicitly set `SMS_PROVIDER=disabled` and
leave provider secrets unset. Phone verification, phone OTP, SMS MFA, phone
recovery, and SMS security messages will fail as unavailable; no SMS will be
reported as delivered. Email remains mandatory.

## Startup and delivery behavior

Missing provider selection, development provider selection, provider credentials,
sender configuration, or an HTTPS app URL fails production environment loading.
Configuration errors identify variable names but never include secret values.
Provider calls have a ten-second timeout and return bounded, provider-specific
errors without echoing provider response bodies or message contents. OTP and
recovery tokens are invalidated when immediate delivery fails; the request
returns a server error rather than treating the message as sent.

The notification outbox stores events and delivery attempts in PostgreSQL. The
worker materializes outbox attempts, dispatches them through the configured
adapters, and retries failed attempts with bounded delays before dead-lettering
them. A row claim prevents concurrent workers from dispatching the same live
attempt. Provider acceptance is not proof of handset/mailbox delivery. If a
process dies after a provider accepted a request but before PostgreSQL records
that result, retry may cause a duplicate; providers do not share a universal
idempotency-key contract. The database attempt and dead-letter records are the
operational audit trail.

## Safe verification and local development

Run provider, authentication, MFA, notification, and queue checks against
disposable PostgreSQL and Redis services. The normal test setup clears only the
selected Redis database, so both URLs must point to disposable services created
only for this test run. Test startup requires explicit isolation flags, rejects
developer PostgreSQL ports 5432/5433 and Redis port 6379, and has no localhost
fallback:

```sh
TEST_DATABASE_ISOLATED=true \\
TEST_DATABASE_URL=postgresql://<test-user>:<test-password>@127.0.0.1:<test-port>/<test-db> \\
TEST_REDIS_ISOLATED=true \\
TEST_REDIS_URL=redis://127.0.0.1:<test-redis-port>/0 \\
npm exec vitest -- run --config vitest.messaging-isolated.config.ts
```

Provider tests replace `fetch` with isolated mocks. To verify a production
deployment, inspect that the expected variable names are present through the
platform's secret/configuration interface, then use a provider-approved test
destination and account sandbox where available. Do not print credential values
or send test OTPs to user accounts.

For local manual verification, keep `NODE_ENV=development` and explicitly select
the development adapters. They intentionally print codes only to the local
terminal. Isolated automated tests use mock adapters or the test-only setup, not
production provider credentials. `EMAIL_BASE_URL=http://localhost:3000` and
development provider settings are for local use only.

Common startup errors name the missing variable and selected provider. For
provider rejection, verify the account is enabled, sender identity is approved,
the SMS origin is international/E.164 where required, and the account has
delivery quota. Retries are bounded; inspect delivery attempts/dead letters
without logging message bodies or OTPs.
