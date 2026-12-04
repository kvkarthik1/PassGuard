# PassGuard Security Design

## 1. Purpose and scope

This document summarizes security mechanisms implemented in PassGuard and explains important trust boundaries and limitations. It is intended for developers, reviewers, and security-conscious users.

PassGuard is a development project for local use and authorized security testing. It has not been independently security-audited or production-certified. The controls below should not be interpreted as a guarantee that the application is free of vulnerabilities.

## 2. Account authentication and sessions

The application documents the following backend controls:

- Account passwords are hashed with Argon2id rather than stored as plaintext.
- Session tokens are stored as hashes in the database.
- Session cookies are configured as HttpOnly and SameSite=Lax; Secure behavior is configurable for the deployment environment.
- Session lifetime is configured by the backend.
- Login attempts are rate-limited.
- The backend validates request Origin information as a CSRF mitigation.
- CORS is restricted to configured origins.

Deployment owners must configure the allowed frontend origin and cookie security settings for their actual environment. Local development settings should not be copied unchanged into a public deployment.

## 3. Password vault

The vault uses a separate Vault Master Password. The browser derives a key with Argon2id and uses AES-GCM for encryption and decryption.

Security boundaries:

- The Vault Master Password is distinct from the account password.
- Vault cryptographic operations are performed in the browser.
- Protect the user's endpoint and browser. Malware, keyloggers, malicious extensions, or script injection in the application origin may compromise data while it is unlocked.
- Losing the Vault Master Password may make encrypted vault contents unrecoverable, depending on the application's recovery design.
- Do not describe the vault as independently audited or as immune to client-side compromise.

## 4. Request and application protections

The backend includes:

- CSRF Origin validation.
- Login rate limiting.
- Restricted CORS configuration.
- HttpOnly session cookies with SameSite behavior.
- Hashed session tokens in persistent storage.

These controls reduce specific risks but do not replace authorization checks, input validation, secure deployment configuration, dependency maintenance, logging hygiene, or security review.

## 5. Kali Crunch integration

The optional Kali Crunch agent uses a configured agent URL and authentication token. Keep the agent on a trusted network, protect the token, and avoid exposing the agent service directly to the public internet.

The agent's job registry is in memory. Restarting the agent interrupts running jobs and loses its in-memory job registry. Generated wordlists can consume substantial storage; retain and enforce resource limits appropriate to the host.

Use wordlist generation only for systems, accounts, and environments for which you have explicit authorization.

## 6. Configuration and deployment checklist

Before exposing an instance beyond local development:

- Set the exact allowed frontend origin; do not use permissive CORS.
- Enable Secure cookies when running behind HTTPS.
- Protect environment files and agent credentials.
- Use a trusted HTTPS reverse proxy and restrict network access to the API and optional agent.
- Keep Python and JavaScript dependencies updated.
- Back up the SQLite database securely and restrict file permissions.
- Avoid logging passwords, session tokens, Vault Master Passwords, or decrypted vault contents.
- Review access controls for administrative endpoints.
- Monitor storage consumption for wordlist jobs.
- Perform an independent security review appropriate to the deployment's risk.

## 7. Reporting a vulnerability

Please do not publish exploitable vulnerability details, credentials, tokens, or personal data in a public issue. Use GitHub's private vulnerability reporting feature for this repository if it is enabled. Otherwise, contact the repository maintainer through a private channel before public disclosure.

## 8. Responsible use

PassGuard and its wordlist-generation integrations are intended for education, local development, and authorized security testing. Users are responsible for obtaining permission before testing passwords, accounts, networks, or systems.