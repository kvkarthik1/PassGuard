# Contributing to PassGuard

Thank you for your interest in improving PassGuard. Contributions that improve correctness, security, accessibility, documentation, and maintainability are welcome.

## 1. Before you start

- Read `README.md` for setup instructions.
- Review `docs/ARCHITECTURE.md` to understand the main components.
- Review `docs/SECURITY_DESIGN.md` before changing authentication, sessions, vault cryptography, or the Crunch integration.
- For significant changes, open an issue first to discuss the proposed approach.

## 2. Development principles

- Keep changes focused and explain the problem they solve.
- Do not commit `.env` files, credentials, session tokens, databases, generated wordlists, or personal data.
- Do not weaken authentication, authorization, CSRF, CORS, cookie, or rate-limiting controls to make development easier.
- Do not log passwords, tokens, Vault Master Passwords, or decrypted vault contents.
- Preserve the separation between account authentication and the Vault Master Password.
- Treat the Kali Crunch agent as an optional integration.
- Update documentation when behavior, configuration, or limitations change.

## 3. Suggested workflow

1. Fork the repository.
2. Create a focused branch from `main`.
3. Make the smallest coherent change.
4. Review your diff and remove unrelated changes.
5. Run the relevant checks for the area you changed.
6. Update documentation when needed.
7. Open a pull request describing the motivation, implementation, security impact, and validation performed.

## 4. Local validation

Use the commands relevant to your changes.

### Backend

```powershell
.\.venv\Scripts\python.exe -m compileall -q backend
.\.venv\Scripts\python.exe -m pip check
```

### Frontend

```powershell
cd frontend
npm.cmd run build
```

These commands check compilation, dependency consistency, and the production frontend build. They do not replace feature-specific tests or security review.

## 5. Pull request checklist

- [ ] The change has a clear purpose and limited scope.
- [ ] No secrets, personal data, databases, or generated wordlists are included.
- [ ] Security-sensitive behavior has been reviewed.
- [ ] Relevant validation has been run and its result is described.
- [ ] Documentation and configuration examples are updated if needed.
- [ ] Known limitations and trade-offs are disclosed.

## 6. Security issues

Do not report exploitable vulnerabilities in public issues. Follow the private reporting guidance in `docs/SECURITY_DESIGN.md`.

## 7. Scope

By contributing, you agree that your contribution is submitted for inclusion in the project under the repository's applicable license. If the repository does not yet contain a license, clarify licensing with the maintainer before contributing.