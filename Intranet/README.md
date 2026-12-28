# Secure Intranet

A Linux-ready Next.js application served at `https://intranet.altnavl.com/`, with MariaDB, server-enforced role/page authorization, editable dashboard content, user administration, revocable sessions, CSRF protection, rate limiting, and security audit events. Its brand foundation comes from the supplied ALTNAVL stylesheet at `public/css/styles.css`, which is served publicly as `https://intranet.altnavl.com/css/styles.css`; the intranet-specific rules extend those shared tokens.

## Important HIPAA statement

This application is **not HIPAA compliant by itself**. HIPAA compliance is a shared technical, contractual, and operational responsibility. Before storing or transmitting electronic protected health information (ePHI), use hosting and every relevant vendor under a signed Business Associate Agreement (BAA); complete a documented risk analysis; configure access, workforce training, incident response, disaster recovery, retention, disposal, and breach-notification procedures; and have your compliance and security professionals approve the system.

The dashboard is intended for links and general internal content. Do not place ePHI in content blocks until your organization has explicitly approved the data flow, retention, backup, and access model.

## Linux deployment

Prerequisites: a maintained Linux distribution, Docker Engine with Compose, a DNS name, and a TLS-terminating reverse proxy.

1. Copy `.env.example` to `.env`. Generate unique random values for `MARIADB_PASSWORD`, `MARIADB_ROOT_PASSWORD`, `AUDIT_IP_PEPPER`, and `BOOTSTRAP_TOKEN`. Keep `.env` out of source control and store production secrets in a secrets manager.
2. Build the image with `docker compose build`.
3. Apply migrations using a one-off image invocation: `docker compose run --rm app sh -c "npm run db:migrate"`. For tightly controlled production environments, run migrations as a separate release job.
4. Start the service with `docker compose up -d`.
5. Put Nginx, Caddy, or a managed load balancer in front of `127.0.0.1:3000`. An Nginx example is in `deployment/nginx.conf`. Replace the sample hostname and certificate paths.
6. Bootstrap the first administrator once:

   ```bash
   curl --fail --request POST https://intranet.altnavl.com/api/auth/bootstrap \
     --header "Authorization: Bearer $BOOTSTRAP_TOKEN" \
     --header "Content-Type: application/json" \
     --data '{"email":"admin@example.org","displayName":"Intranet Administrator","password":"use-a-unique-strong-passphrase"}'
   ```

7. Remove `BOOTSTRAP_TOKEN` from the running application after successful bootstrap and redeploy/restart.

The app binds only to loopback in the supplied Compose file. Do not expose port 3000 publicly.

## Security architecture

- Passwords use Node’s `scrypt` with a per-password random salt and constant-time comparison. Passwords must be 14–256 characters.
- Sessions use 256-bit random opaque tokens. Only a SHA-256 token digest is stored. Cookies are `Secure`, `HttpOnly`, `SameSite=Strict`, and `__Host-` scoped. Sessions expire by default after one day and are revocable.
- State-changing calls require a synchronizer CSRF token in a custom header.
- Five failed attempts for the same account/IP key trigger a 15-minute block. For a large cluster, retain MariaDB as the shared limiter or place an additional managed WAF/rate limiter in front.
- Authorization is checked server-side for each page/API operation. Hiding a control in the browser is never treated as authorization.
- Audit records cover successful and failed logins, rate limits, denied access, content changes, user changes, password resets, role changes, permission changes, logout, and bootstrap.
- The schema reserves encrypted MFA secret storage and an `mfa_required` flag. MFA verification is intentionally not enabled until an approved TOTP/WebAuthn provider and key-management design are selected.

## Required production controls

- **Hosting/BAA:** Use only infrastructure, monitoring, email/SMS, identity, backup, and support vendors covered by BAAs when they may handle ePHI.
- **TLS:** Require TLS 1.2+, redirect HTTP, enable HSTS after certificate validation, and encrypt database and backups at rest using organization-controlled KMS keys where possible.
- **Key management:** Store secrets and any future MFA encryption key in a managed secrets service. Rotate on a schedule and after incidents. Do not reuse the database password, audit pepper, session material, or encryption keys.
- **Access:** Use least privilege, separate administrator accounts, timely deprovisioning, quarterly access reviews, and MFA for administrators before production use. Consider SSO with an approved identity provider instead of local passwords.
- **Audit:** Ship database audit events and infrastructure logs to tamper-resistant centralized storage. Define a documented retention period—commonly six years for HIPAA-required documentation, subject to counsel and state law—and restrict log access. Do not log passwords, session tokens, CSRF tokens, or content bodies.
- **Backups:** Use encrypted automated MariaDB backups plus point-in-time recovery where supported. Keep at least one isolated/immutable copy, monitor backup jobs, and perform documented restore tests. Define and approve RPO/RTO.
- **Operations:** Patch the OS, container base images, database, and dependencies; scan images and dependencies; monitor authentication anomalies; maintain incident response, contingency, disaster-recovery, and breach-notification procedures.
- **Network:** Place the database on a private network, restrict administration by VPN/zero-trust access where practical, use a WAF, and deny direct database ingress.
- **Data minimization:** Avoid ePHI in dashboard blocks, audit metadata, URLs, and account display names. Establish retention and secure deletion processes.

## Database schema

The Drizzle schema is in `db/schema.ts`; generated, reviewable MariaDB SQL migrations are stored in `drizzle-mariadb/`. Main tables:

- `users`, `roles`, `pages`, and `permissions` implement accounts and page-level authorization.
- `content_blocks` stores ordered links, notices, and text.
- `sessions` stores hashed, revocable sessions and CSRF digests.
- `login_attempts` provides shared rate-limit state.
- `audit_logs` records security and administrative events.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | MariaDB/MySQL connection URI |
| `DB_SSL` | Use `disable` only for the private Compose network; use TLS in managed production databases |
| `DB_POOL_SIZE` | Per-instance connection pool size |
| `SESSION_DAYS` | Absolute session lifetime |
| `AUDIT_IP_PEPPER` | Secret pepper used before IP addresses are written to audit/rate-limit data |
| `BOOTSTRAP_TOKEN` | One-time first-administrator authorization; remove after setup |
| `MARIADB_PASSWORD`, `MARIADB_ROOT_PASSWORD` | Used only by the supplied Compose database |
| `HOSTNAME`, `PORT` | Node listener settings |

## MFA completion path

Use WebAuthn/passkeys or TOTP through a security-reviewed library/provider. Encrypt enrollment secrets with an envelope-encryption key held outside MariaDB, require a recent password/MFA assertion for enrollment and recovery, issue one-time hashed recovery codes, audit every enrollment/recovery/change, and enforce MFA at least for administrators. Do not store raw TOTP secrets or recovery codes.

## Verification checklist

Before go-live, test disabled users, password reset, permission denial, CSRF rejection, rate limits, session expiry/revocation, log delivery, database restore, TLS configuration, headers, vulnerability scans, and incident response. Commission an independent security review and penetration test for any ePHI deployment.
