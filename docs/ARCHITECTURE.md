# PassGuard Architecture

## 1. Overview

PassGuard is a full-stack password-security application. The browser interface is built with React and Vite. The API is built with FastAPI and uses SQLite for application data. An optional Kali Linux Crunch agent can be connected for wordlist-generation jobs.

This document describes the high-level design and the boundaries between the application components. It is not a substitute for reviewing the implementation when making security-sensitive changes.

## 2. Main components

| Component | Responsibility |
|---|---|
| React frontend | User interface, navigation, password analysis and generation workflows, vault user experience, and API requests |
| FastAPI backend | Authentication, sessions, application APIs, account-related operations, and persistence |
| SQLite database | Stores application records such as users, sessions, vault metadata/entries, rate-limit state, and Crunch job references |
| Browser cryptography | Derives the vault encryption key and encrypts/decrypts vault data in the browser |
| Native wordlist generator | Generates supported wordlists within the application's configured limits |
| Kali Crunch agent (optional) | Runs Crunch jobs on a separate Kali Linux environment and exposes agent endpoints to the backend |

## 3. High-level architecture

```mermaid
flowchart LR
    U[User] --> FE[React frontend]
    FE -->|HTTPS or local development API requests| API[FastAPI backend]
    API --> DB[(SQLite database)]
    FE -->|Vault key derivation and encryption| CRYPTO[Browser cryptography]
    FE -->|Native generation request| NATIVE[Native wordlist generator]
    API -->|Authenticated agent requests| AGENT[Kali Crunch agent]
    AGENT --> CRUNCH[Crunch utility]
    AGENT --> JOBS[Generated job files]
```

The Kali agent is optional. The core application can be used without connecting it. The browser vault cryptography is a separate trust boundary from backend account authentication.

## 4. Important data flows

### Authentication and API access

1. The user interacts with the React frontend.
2. The frontend sends API requests to FastAPI with browser credentials enabled.
3. The backend validates the request and session.
4. Application records are read from or written to SQLite as required.
5. The backend returns the API response to the frontend.

The backend uses session cookies; see `SECURITY_DESIGN.md` for the documented controls and limitations.

### Password vault

1. The user unlocks the vault with a separate Vault Master Password.
2. The browser derives a key using Argon2id.
3. Vault data is encrypted/decrypted in the browser using AES-GCM.
4. The backend stores application vault records, while the encryption workflow is performed client-side.

Do not interpret client-side encryption as protection against a compromised browser, malicious extensions, or malware on the user's device.

### Wordlist generation

PassGuard provides a native wordlist-generation workflow with configurable patterns and resource limits. The optional Crunch integration sends job requests through the backend to a separately running Kali agent. The agent invokes the Crunch utility and manages generated job output.

The Crunch agent's job registry is in memory. Restarting the agent interrupts running jobs and loses its in-memory job registry.

## 5. Technology overview

- Frontend: React 19 and Vite
- Backend: Python and FastAPI
- Persistence: SQLite
- Password hashing: Argon2id
- Vault key derivation: Argon2id in the browser
- Vault encryption: AES-GCM in the browser
- Optional wordlist engine: Kali Linux Crunch

Refer to the source manifests and configuration files for the exact dependency versions.

## 6. Design boundaries and operational notes

- The frontend is not a trusted environment when the user's device or browser is compromised.
- The backend is responsible for authentication and application API enforcement.
- Vault encryption is performed in the browser and uses a separate master password.
- The Kali Crunch integration is optional and should be exposed only to trusted clients and networks.
- Live packet-capture functionality depends on the relevant capture utilities and operating-system permissions being installed and configured.
- This architecture description is high-level. Verify implementation details in source code before relying on them for a production deployment.