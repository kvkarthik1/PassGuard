# Changelog

All notable project changes are documented in this file.

This project is currently presented as a development project for local use and authorized security testing. It has not been independently audited or production-certified.

## [1.0.0] - 2026-12-04

### Added
- Password analysis with strength feedback and estimated crack-time information.
- Password generation tools.
- Password vault with browser-side Argon2id key derivation and AES-GCM encryption, protected by a separate vault master password.
- Analysis history and account/profile settings.
- Native wordlist generation with configurable patterns, previews, search, random selection, export, and generation history.
- Optional Kali Linux Crunch integration through a separate agent.
- Administrative user-maintenance functionality.
- README application screenshot gallery with 11 screenshots captured from the project application.
- Project setup, configuration, architecture, security-model, validation, and troubleshooting documentation.

### Security and implementation notes
- Backend account passwords are hashed using Argon2id.
- Session handling uses HttpOnly cookies with SameSite configuration and configurable Secure-cookie behavior.
- CSRF Origin validation, login rate limiting, restricted CORS, and hashed session tokens are implemented.
- Vault encryption is performed in the browser; the vault master password is separate from the account password.

### Known limitations
- The project is intended for local development and authorized security testing.
- The application has not been independently security-audited or production-certified.
- The optional Kali Crunch agent keeps its job registry in memory; restarting the agent interrupts running jobs and loses its in-memory job registry.
- Live packet-capture capabilities depend on the required capture tools and environment being installed and configured.