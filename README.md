# PassGuard

PassGuard is a password-security application built with React, FastAPI, Python and SQLite. It brings password analysis, password generation, an encrypted password vault and wordlist-generation tools into one interface.

The project combines browser-side password-security features with a backend API and an optional Kali Linux integration for running Crunch wordlist-generation jobs.

> **Project status:** Development project for local use and authorized security testing. It has not been presented as an independently audited or production-certified security product.

## Application screenshots

The following screenshots show the main PassGuard application interfaces.

<table>
<tr>
<td width="50%"><strong>01. Login</strong><br><img src="docs/screenshots/gallery/01-login.png" width="100%" alt="PassGuard Login"></td>
<td width="50%"><strong>02. Dashboard</strong><br><img src="docs/screenshots/gallery/02-dashboard.png" width="100%" alt="PassGuard Dashboard"></td>
</tr>
<tr>
<td><strong>03. Password Analyzer</strong><br><img src="docs/screenshots/gallery/03-password-analyzer.png" width="100%" alt="Password Analyzer"></td>
<td><strong>04. Password Generator</strong><br><img src="docs/screenshots/gallery/04-password-generator.png" width="100%" alt="Password Generator"></td>
</tr>
<tr>
<td><strong>05. Password Vault</strong><br><img src="docs/screenshots/gallery/05-password-vault.png" width="100%" alt="Encrypted Password Vault"></td>
<td><strong>06. Analysis History</strong><br><img src="docs/screenshots/gallery/06-analysis-history.png" width="100%" alt="Analysis History"></td>
</tr>
<tr>
<td colspan="2" align="center"><strong>07. Settings</strong><br><img src="docs/screenshots/gallery/07-settings.png" width="70%" alt="PassGuard Settings"></td>
</tr>
</table>
## Detailed feature screenshots

These additional screenshots show supplementary views of important PassGuard features.

<table>
<tr>
<td width="50%"><strong>01. Password Analyzer - Additional View</strong><br><img src="docs/screenshots/gallery/details/01-password-analyzer-additional.png" width="100%" alt="Additional Password Analyzer interface"></td>
<td width="50%"><strong>02. Password Generator - Additional View 1</strong><br><img src="docs/screenshots/gallery/details/02-password-generator-additional.png" width="100%" alt="Additional Password Generator interface"></td>
</tr>
<tr>
<td width="50%"><strong>03. Password Generator - Additional View 2</strong><br><img src="docs/screenshots/gallery/details/03-password-generator-additional.png" width="100%" alt="Another Password Generator interface"></td>
<td width="50%"><strong>04. Password Vault - Additional View</strong><br><img src="docs/screenshots/gallery/details/04-password-vault-additional.png" width="100%" alt="Additional Password Vault interface"></td>
</tr>
</table>

## Features

### Password analysis

- Analyzes password strength and provides feedback about predictable patterns.
- Includes a separate **Password Crack Time Estimator** using the `zxcvbn-ts` library.
- Estimates password guessability under different attack scenarios.
- Runs the estimator in the browser; it does not perform an actual password-cracking attack.

### Password generation

- Generates passwords using configurable options.
- Helps users create unique passwords rather than reusing predictable combinations.

### Password vault

- Stores vault entries using browser-side encryption.
- Uses Argon2id-based key derivation and AES-GCM authenticated encryption.
- Uses a separate Vault Master Password.
- Performs vault encryption and decryption in the browser.

### Native Wordlist Generator

- Supports character-based and token-based generation.
- Supports configurable patterns and lengths from 7 to 15 characters.
- Provides batch generation, preview, search and random selection.
- Exports generated entries as TXT files.
- Maintains generation iteration history.
- Applies configured generation limits to control resource usage.

### Crunch Engine Center

- Connects the application to a separate Kali Linux agent running Crunch.
- Supports job creation, status retrieval and stopping jobs.
- Provides job history and generated-wordlist downloads.
- Handles available partial output from jobs stopped by configured resource limits.
- Uses token-based agent authentication and configured resource limits.

### Account and application management

- User registration and login.
- Dashboard and profile management.
- Analysis history.
- Application settings and reset-data functionality.
- Administrative user-maintenance functionality.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React 19, Vite, JavaScript, CSS |
| Backend | Python, FastAPI |
| Database | SQLite |
| Backend password hashing | Argon2id |
| Password estimation | `zxcvbn-ts` |
| Vault key derivation | Argon2id |
| Vault encryption | AES-GCM |
| Wordlist generation | Native generator, Kali Linux Crunch |
| Kali integration | Python agent, HTTP API |
| Virtualization for integration testing | Oracle VirtualBox, Kali Linux |

## Project documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Security Design](docs/SECURITY_DESIGN.md)
- [Contributing Guidelines](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [Crunch Integration Setup](CRUNCH_INTEGRATION_SETUP.md)
## Architecture

PassGuard uses a React frontend, a FastAPI backend and an SQLite database. The optional Crunch integration runs separately inside Kali Linux.

```mermaid
flowchart TD
    User[User] --> Frontend[React and Vite]
    Frontend --> Backend[FastAPI Backend]
    Backend --> Database[(SQLite Database)]
    Frontend --> Estimator[zxcvbn-ts Estimator]
    Frontend --> Vault[Browser-side Encrypted Vault]
    Backend --> Agent[Kali Linux Python Agent]
    Agent --> Crunch[Crunch Utility]
    Crunch --> Files[Generated Wordlist Files]
    Files --> Agent
    Agent --> Backend
```

### Component responsibilities

- **React frontend:** Provides the application interface and runs browser-side password estimation and vault cryptography.
- **FastAPI backend:** Handles API requests, authentication, session management and database operations.
- **SQLite:** Stores application records, user information, session records and related metadata.
- **Password estimator:** Uses `zxcvbn-ts` to estimate password guessability based on recognizable patterns.
- **Password vault:** Derives a key from the separate Vault Master Password and encrypts/decrypts vault data in the browser.
- **Kali agent:** Receives authenticated requests from the backend and manages Crunch processes and their output.

## Password estimation

The Password Crack Time Estimator uses `zxcvbn-ts`. Rather than relying only on password length or the number of character types, zxcvbn evaluates patterns such as common words, sequences, repetitions and predictable combinations.

The estimator provides a strength score, feedback and approximate guessing-time estimates using different attack-rate assumptions, including throttled online, unthrottled online, slow-hash and fast-hash scenarios.

These estimates are educational approximations. They are not a guarantee of real-world cracking time. Actual difficulty depends on the attacker's hardware, attack method, password-hashing algorithm, rate limits and other conditions. The estimator does not attempt to crack the supplied password.

## Vault security model

The vault uses two cryptographic building blocks:

- **Argon2id:** Derives an encryption key from the separate Vault Master Password.
- **AES-GCM:** Encrypts vault entries and provides authenticated encryption.

Vault encryption and decryption are performed in the browser. The backend stores the encrypted vault data rather than performing vault decryption.

The Vault Master Password is distinct from the normal account login password. Keep it private and make a secure recovery plan: losing it may mean losing access to the encrypted vault. Browser security and the security of the device remain important to the overall protection of vault data.

## Wordlist generation

PassGuard contains two distinct wordlist-generation paths.

### Native generator

The Native Wordlist Generator runs within the PassGuard application and does not require the external Crunch utility. It supports character-based and token-based generation, pattern configuration, preview, search, random selection, TXT export and iteration history.

Configured limits include:

| Setting | Limit |
|---|---:|
| Generation length | 7-15 characters |
| Maximum batch size | 50,000 entries |
| Maximum in-memory generation | 1,000,000 entries |

### Kali Linux Crunch integration

The Crunch Engine Center uses an independent Python agent running in Kali Linux. The Windows-hosted PassGuard backend communicates with the agent over the configured private network. The agent invokes the Crunch command-line utility, monitors jobs and makes generated output available through the backend's download workflow.

Configured agent resource controls include:

| Setting | Limit |
|---|---:|
| Maximum output size per job | 500 MB |
| Maximum concurrent jobs | 2 |
| Minimum free disk-space threshold | 256 MB |
| Resource-monitoring interval | 0.5 seconds |
| Maximum split-file size | 50 MB |

The documented API download endpoint has an 80 MB archive limit. Resource-limited jobs may be stopped while preserving available partial output for download.

The agent's job registry is held in memory. Restarting the Kali agent interrupts active jobs and does not preserve its in-memory job registry.

Use wordlist generation only for authorized security testing and password-recovery activities. Do not use generated wordlists for credential stuffing or unauthorized login attempts.

## Authentication and application security

The backend includes application-level security controls such as:

- Argon2id-based password hashing.
- Server-managed sessions.
- HTTP-only session cookies.
- SameSite cookie configuration.
- Configurable Secure cookie behavior.
- Session validation and expiration.
- Login rate limiting.
- Request-origin validation for state-changing requests.
- Restricted CORS configuration.
- Hashed session-token storage.
- Administrative role checks.
- Token authentication for the Kali agent.

The session cookie is configured with a 12-hour session lifetime. The Secure attribute should be enabled when the application is served over HTTPS.

These controls do not constitute a security certification or a guarantee that the application is free of vulnerabilities. Review the deployment configuration and perform an independent security assessment before using the application with sensitive data or exposing it beyond a trusted development environment.

## Repository structure

```text
PassGuard/
+-- backend/
|   +-- app/
|   |   \-- main.py
|   \-- requirements.txt
+-- frontend/
|   +-- public/
|   +-- src/
|   |   +-- App.jsx
|   |   +-- CrunchCenter.jsx
|   |   +-- PasswordCrackEstimator.jsx
|   |   +-- VaultPage.jsx
|   |   \-- vaultCrypto.js
|   +-- package.json
|   \-- vite.config.js
+-- kali_agent/
|   +-- agent.py
|   +-- README.md
|   \-- requirements.txt
+-- .env.example
+-- CRUNCH_INTEGRATION_SETUP.md
+-- start-passguard.ps1
\-- stop-passguard.ps1
```

## Requirements

For the Windows application:

- Windows 10 or Windows 11.
- Python 3.10 or later.
- Node.js and npm.
- Git.

For the optional Crunch integration:

- Oracle VirtualBox or another Kali Linux environment.
- Kali Linux with Crunch installed.
- Python available in the Kali environment.
- A private network connection between the Windows host and Kali VM.

## Installation and local development

### 1. Clone the repository

Open PowerShell:

```powershell
git clone https://github.com/kvkarthik1/PassGuard.git
cd PassGuard
```

### 2. Create and activate the Python environment

From the repository root:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
```

### 3. Install backend dependencies

```powershell
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt
```

### 4. Configure local environment

Review `.env.example` and configure the environment values needed by your setup. Email-related settings are only needed when using the corresponding email functionality.

Do not commit real credentials, agent tokens, encryption keys or `.env` files. Keep secrets in the local environment and use strong, unique values.

### 5. Start the backend

Run from the repository root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --app-dir backend
```

The backend normally listens at:

```text
http://localhost:8000
```

### 6. Install frontend dependencies

Open a second PowerShell terminal:

```powershell
cd frontend
npm install
```

### 7. Start the frontend

```powershell
npm run dev
```

Open the local URL printed by Vite. The default is:

```text
http://localhost:5173
```

The backend and frontend must both be running for the complete application to work.

## Optional Kali Crunch setup

The Crunch integration is optional. The password analyzer, estimator, generator and vault do not require the Kali agent.

For the Crunch integration:

1. Set up a Kali Linux VM.
2. Install Crunch in Kali.
3. Configure a private VirtualBox Host-only network between Windows and Kali.
4. Set up the Python agent using the instructions in `kali_agent/README.md`.
5. Configure the backend with the agent URL and matching authentication token.
6. Follow the detailed network and integration instructions in [`CRUNCH_INTEGRATION_SETUP.md`](CRUNCH_INTEGRATION_SETUP.md).

Keep the agent on a private network. Do not expose it as an unrestricted public service.

## Validation commands

Run backend checks from the repository root:

```powershell
.\.venv\Scripts\python.exe -m compileall -q backend
.\.venv\Scripts\python.exe -m pip check
```

Run the frontend production build:

```powershell
cd frontend
npm run build
```

Run Kali agent syntax validation from the agent directory:

```bash
python3 -m py_compile agent.py
```

These commands provide basic syntax, dependency and build validation. They are not a substitute for functional, integration or security testing.

## Troubleshooting

### Frontend cannot reach the backend

- Confirm the FastAPI backend is running.
- Confirm the frontend API base URL points to the correct backend address.
- Check the browser console and backend terminal for errors.
- Review the configured CORS and trusted-origin settings.

### Crunch agent is unavailable

- Confirm the Kali VM is running.
- Confirm the agent process is running in Kali.
- Check Host-only network connectivity between Windows and Kali.
- Verify that the backend agent URL and authentication token match the agent configuration.
- Confirm Crunch is installed and available in Kali.

### Vault cannot be unlocked

- Confirm that the correct Vault Master Password is being used.
- Remember that the Vault Master Password is separate from the account login password.
- Do not delete or overwrite the database before backing up important encrypted vault data.

## Development notes and limitations

- PassGuard is currently intended for local development and testing.
- The optional Crunch integration depends on a separately running Kali Linux agent.
- The agent's job registry is in memory and is not preserved across agent restarts.
- Crunch jobs are subject to configured output, disk-space and concurrency limits.
- The documented API download endpoint has an 80 MB archive limit.
- Production deployment requires additional security review, HTTPS configuration, operational monitoring and backup planning.

## Contributing

This is a development project. Suggestions, bug reports and improvements are welcome. When reporting an issue, include the relevant steps to reproduce it and remove passwords, tokens, personal information and other secrets from logs or screenshots.

## License

No license has been added to this repository. Until a license is added, public visibility does not automatically grant permission to reuse, modify or redistribute the source code.

