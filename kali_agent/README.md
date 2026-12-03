# PassGuard Crunch Agent (Kali Linux / VirtualBox)

This local agent executes the real `crunch` binary for authorized offline recovery and security-testing wordlists. Keep it on a VirtualBox **Host-only** network. Do not expose port 8765 to the internet or use port forwarding.

## 1. Install Crunch and Python dependencies in Kali

```bash
sudo apt update
sudo apt install -y crunch python3-venv
mkdir -p ~/passguard-agent && cd ~/passguard-agent
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
```

Copy `agent.py` and `requirements.txt` into `~/passguard-agent` (or copy the `kali_agent` folder).

## 2. Configure a shared token

Generate a long random token in Kali:

```bash
python3 -c 'import secrets; print(secrets.token_urlsafe(48))'
```

Set the **same** token in the Windows backend environment variable `PASSGUARD_KALI_AGENT_TOKEN`. Keep it private. Find Kali's Host-only IP with `ip -4 addr` (commonly a `192.168.56.x` address, but use the actual value).

## 3. Start the agent

```bash
export PASSGUARD_KALI_AGENT_TOKEN='PASTE_THE_RANDOM_TOKEN_HERE'
export CRUNCH_BIN="$(command -v crunch)"
export PASSGUARD_CRUNCH_OUTPUT="$HOME/passguard-wordlists"
mkdir -p "$PASSGUARD_CRUNCH_OUTPUT"
uvicorn agent:app --host 0.0.0.0 --port 8765
```

Bind `0.0.0.0` only while the VM network adapter is Host-only and firewall the port to the Windows host-only address. Do not bridge this service to a public network. The API requires the bearer token for all job and download endpoints.

## 4. Configure Windows PassGuard backend

In the PowerShell window used to start FastAPI, set:

```powershell
$env:PASSGUARD_KALI_AGENT_URL = "http://KALI_HOST_ONLY_IP:8765"
$env:PASSGUARD_KALI_AGENT_TOKEN = "PASTE_THE_SAME_RANDOM_TOKEN_HERE"
```

Replace `KALI_HOST_ONLY_IP` with the actual Kali Host-only IP. Restart the FastAPI backend after setting these variables. Open PassGuard → Password Generation Center → Crunch Engine → refresh the connection.

## Supported pattern families

- Character groups: lowercase, uppercase, digits, symbols, lowercase+digits, uppercase+digits, mixed alphanumeric, all groups.
- Custom Crunch template: `@` lowercase, `,` uppercase, `%` digit, `^` symbol; literal characters are retained.
- Word permutation: Crunch `-p` mode with a bounded list of simple tokens.
- Fixed prefix/suffix: supported with equal min/max length (fixed-width template generation).
- Split output: Crunch `-b` file-size splitting. The agent archives all chunks for download.
- Lowercase consecutive duplicate limit: maps to Crunch `-d` for lowercase-class repetitions only. It is **not** a global total-occurrence/per-character limit; that behavior is not claimed or silently emulated. The UI labels this limitation explicitly.

## Operational notes

- Keep the Kali VM powered on while running a Crunch job.
- Job metadata is stored in PassGuard's SQLite database on Windows. The agent's in-memory process registry is reset if Kali reboots; completed output files remain in `~/passguard-wordlists`.
- The current dashboard downloads a ZIP archive of split output. The API limits a single download archive to 80 MB; larger outputs remain on Kali for manual transfer or future shared-folder integration.
- Crunch does not provide a reliable universal percentage for every mode. The dashboard reports live job state and output bytes; it does not invent a percentage.
- This is a local development integration. Before production use, add TLS, strict firewall rules, durable agent job metadata, output retention controls, and operational monitoring.
