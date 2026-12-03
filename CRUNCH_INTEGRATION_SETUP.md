# PassGuard + Kali Crunch integration

This package adds a real Crunch Engine tab to the existing Password Generation Center. The existing Secure Password Generator and Native Wordlist Generator remain in place.

## Architecture

- **Windows:** existing React/Vite frontend, FastAPI backend and PassGuard SQLite database.
- **Kali Linux VM:** `kali_agent/agent.py`, which invokes the installed `crunch` binary with a validated argument list (`shell=False`).
- **Network:** VirtualBox Host-only adapter. PassGuard calls the agent over the private host-only address using a bearer token.
- **History:** job ownership and metadata are recorded in the Windows PassGuard database. The Kali VM must remain powered on for active jobs and downloads.

## 1. Back up the current project first (Windows PowerShell)

Run from your existing project directory:

```powershell
$Project = "C:\Users\$env:USERNAME\Downloads\Password-Strength-Checker"
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"
Copy-Item "$Project\frontend\src\App.jsx" "$Project\frontend\src\App.jsx.backup_$Stamp"
Copy-Item "$Project\frontend\src\App.css" "$Project\frontend\src\App.css.backup_$Stamp"
Copy-Item "$Project\backend\app\main.py" "$Project\backend\app\main.py.backup_$Stamp"
```

## 2. Install the updated Windows files

Extract this package and copy these files/folders into your existing project, replacing the matching files:

- `frontend/src/App.jsx`
- `frontend/src/CrunchCenter.jsx` (new)
- `frontend/src/CrunchCenter.css` (new)
- `backend/app/main.py`
- `kali_agent/` (copy this folder somewhere accessible from Kali)

Do not replace your existing `App.css`, `index.css`, `VaultPage.jsx`, `vaultCrypto.js`, or package files. This feature uses a dedicated stylesheet and preserves the rest of the UI.

## 3. Configure VirtualBox networking

1. Shut down the Kali VM.
2. In VirtualBox Manager, open **Settings → Network**.
3. Keep Adapter 1 as your existing NAT adapter if you use it for internet access.
4. Enable Adapter 2 and select **Host-only Adapter**. Select the host-only network created by VirtualBox (often `vboxnet0` on Linux hosts or `VirtualBox Host-Only Ethernet Adapter` on Windows hosts).
5. Start Kali. Run `ip -4 addr` and identify the IP address on the host-only interface (often `192.168.56.x`, but use the actual address).
6. From Windows, test reachability with `Test-NetConnection <KALI_HOST_ONLY_IP> -Port 8765` after the agent is started.

Do not use Bridged networking or router port forwarding for this agent. Bind access to the private host-only network and firewall it to the Windows host wherever possible.

## 4. Install and start the Kali agent

Open a Kali terminal and copy the `kali_agent` folder into Kali. Then:

```bash
sudo apt update
sudo apt install -y crunch python3-venv
cd ~/kali_agent
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python3 -c 'import secrets; print(secrets.token_urlsafe(48))'
```

Copy the generated token somewhere safe. Use the exact same token on Windows. Start the agent:

```bash
export PASSGUARD_KALI_AGENT_TOKEN='YOUR_LONG_RANDOM_TOKEN'
export CRUNCH_BIN="$(command -v crunch)"
export PASSGUARD_CRUNCH_OUTPUT="$HOME/passguard-wordlists"
mkdir -p "$PASSGUARD_CRUNCH_OUTPUT"
uvicorn agent:app --host 0.0.0.0 --port 8765
```

Keep this terminal open while using Crunch Engine. The agent is deliberately not configured as a public service.

## 5. Configure and restart PassGuard backend (Windows PowerShell)

In the PowerShell terminal where you start FastAPI, set:

```powershell
$env:PASSGUARD_KALI_AGENT_URL = "http://<KALI_HOST_ONLY_IP>:8765"
$env:PASSGUARD_KALI_AGENT_TOKEN = "YOUR_LONG_RANDOM_TOKEN"
```

Replace both placeholders with the actual Kali Host-only IP and the token generated in Kali. Then start/restart the backend from the project root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --app-dir backend
```

These environment variables apply only to that PowerShell session. Set them again whenever you open a new terminal, or configure them as user environment variables after you have tested the connection.

## 6. Start the frontend

In a second PowerShell terminal:

```powershell
Set-Location "C:\Users\$env:USERNAME\Downloads\Password-Strength-Checker\frontend"
npm.cmd run dev
```

Open PassGuard → Password Generation Center → **Crunch Engine** → click the refresh icon. The status should change to Connected only if the backend can reach the authenticated Kali agent.

## Pattern families exposed in the GUI

- Character set (custom group selection)
- Custom Crunch template (`@` lowercase, `,` uppercase, `%` digit, `^` symbol)
- Lowercase only
- Uppercase only
- Digits only
- Symbols only
- Lowercase + digits
- Uppercase + digits
- Mixed alphanumeric
- All character groups
- Word permutation (`-p`)

The Native Wordlist tab remains separate and continues to use its existing `?l`, `?u`, `?d`, `?s`, and `?a` pattern syntax.

## Important behavior and limitations

- Crunch writes to disk in Kali. The UI does not load the full generated wordlist into browser memory.
- Crunch file splitting is configured with `-b`; the agent packages the output chunks into a ZIP for the dashboard download.
- The dashboard shows live process state and output size. Crunch has no universal exact percentage for all modes, so the UI intentionally does not invent a progress percentage.
- The optional duplicate cap maps to Crunch `-d` for lowercase-class consecutive repeats. It is not an arbitrary per-character total-occurrence filter and is labelled accordingly.
- Prefix/suffix generation uses a fixed-width Crunch template; choose equal min/max lengths when using those fields. Crunch template `^` uses Crunch's configured symbol charset; the separate custom symbol-set field is for character-set mode.
- The agent keeps process metadata in memory. If Kali reboots, active jobs stop and the in-memory agent job registry is lost. The completed output files remain in `~/passguard-wordlists`; Windows PassGuard retains its job records, but it cannot query the lost in-memory process record after a VM reboot.
- The API download endpoint currently caps an archive at 80 MB. Larger outputs remain on Kali for manual transfer or a future shared-folder workflow.
- This is a local development integration, not a production-hardened remote execution service. Before production use, add TLS, stricter host firewall rules, durable agent job metadata, retention controls, and monitoring.
- Use only for authorized offline password-recovery and security-testing work. Do not use generated lists for automated login attempts or credential stuffing.

## Validation checklist

1. `python -m py_compile backend/app/main.py` succeeds in Windows venv.
2. `python3 -m py_compile agent.py` succeeds in Kali.
3. `crunch 2 2 ab` runs in Kali as a basic local verification.
4. `Test-NetConnection <KALI_HOST_ONLY_IP> -Port 8765` succeeds from Windows.
5. `/api/crunch/connection` reports connected from an authenticated PassGuard session.
6. Run a tiny test only (e.g. lowercase, length 1–2) and verify the job completes and ZIP downloads.
7. Verify the existing Secure Password and Native Wordlist tabs still work.
