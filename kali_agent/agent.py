#!/usr/bin/env python3
"""PassGuard's authenticated local Crunch execution agent for Kali Linux.

Expose this service only on a VirtualBox host-only network. Do not port-forward it
or bind it to a public interface. It accepts constrained wordlist-generation jobs.
"""
import base64
import json
import os
import re
import secrets
import shutil
import signal
import subprocess
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

TOKEN = os.environ.get("PASSGUARD_KALI_AGENT_TOKEN", "")
CRUNCH_BIN = os.environ.get("CRUNCH_BIN", shutil.which("crunch") or "/usr/bin/crunch")
OUTPUT_DIR = Path(
    os.environ.get("PASSGUARD_CRUNCH_OUTPUT", str(Path.home() / "passguard-wordlists"))
).resolve()
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
STATE_FILE = OUTPUT_DIR / ".jobs.json"
MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024
MAX_JOB_OUTPUT_BYTES = 500 * 1024 * 1024
MAX_CONCURRENT_JOBS = 2
MIN_FREE_DISK_BYTES = 256 * 1024 * 1024
RESOURCE_MONITOR_INTERVAL = 0.5
MAX_SPLIT_MB = 50
RESOURCE_MONITOR_STOP = threading.Event()
RESOURCE_MONITOR_THREAD = None

app = FastAPI(title="PassGuard Kali Crunch Agent", version="1.1.0")
JOBS = {}
LOCK = threading.RLock()


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def _save_jobs_locked():
    """Write job metadata atomically. Caller must hold LOCK."""
    data = {}
    for job_id, job in JOBS.items():
        data[job_id] = {
            "status": job.get("status"),
            "created_at": job.get("created_at"),
            "finished_at": job.get("finished_at"),
            "message": job.get("message"),
            "output_name": job.get("output_name"),
            "output_base": str(job.get("output_base", "")),
            "files": [str(path) for path in job.get("files", [])],
            "generated_count": job.get("generated_count", 0),
            "output_bytes": job.get("output_bytes", 0),
            "stop_requested": job.get("stop_requested", False),
            "stop_reason": job.get("stop_reason"),
            "error": job.get("error"),
            "return_code": job.get("return_code"),
            "pid": job.get("pid"),
        }

    temporary_file = STATE_FILE.with_name(STATE_FILE.name + ".tmp")
    temporary_file.write_text(json.dumps(data, indent=2), encoding="utf-8")
    temporary_file.replace(STATE_FILE)


def save_jobs():
    with LOCK:
        _save_jobs_locked()


def process_matches_job(pid, output_base):
    """Confirm a PID is Crunch running in this exact job directory."""
    if not isinstance(pid, int) or pid <= 1:
        return False
    proc_dir = Path("/proc") / str(pid)
    try:
        cwd = Path(os.readlink(proc_dir / "cwd")).resolve()
        cmdline = (proc_dir / "cmdline").read_bytes().replace(b"\0", b" ").lower()
        expected_cwd = output_base.parent.resolve()
        crunch_name = Path(CRUNCH_BIN).name.lower().encode()
        return cwd == expected_cwd and crunch_name in cmdline
    except (OSError, ProcessLookupError):
        return False


def load_jobs():
    """Restore saved jobs and safely reconcile processes after an agent restart."""
    if not STATE_FILE.exists():
        return
    try:
        data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return
    if not isinstance(data, dict):
        return

    changed = False
    with LOCK:
        for job_id, saved in data.items():
            try:
                uuid.UUID(job_id)
                base = Path(saved["output_base"]).resolve()
                if base.parent.parent != OUTPUT_DIR:
                    continue
                files = [Path(value).resolve() for value in saved.get("files", [])]
                if any(path.parent != base.parent or path.suffix.lower() != ".txt" for path in files):
                    continue

                job = {
                    **saved,
                    "output_base": base,
                    "files": files,
                    "process": None,
                    "pid": saved.get("pid"),
                }
                job.setdefault("stop_reason", None)
                job.setdefault("error", None)
                if job.get("status") in {"running", "stopping"}:
                    if not process_matches_job(job.get("pid"), base):
                        was_stopping = job.get("stop_requested") or job.get("status") == "stopping"
                        job["status"] = "stopped" if was_stopping else "failed"
                        job["finished_at"] = utc_now()
                        job["message"] = (
                            "Crunch process stopped before the agent restarted."
                            if was_stopping
                            else "Crunch process was no longer running when the agent restarted."
                        )
                        job["files"] = discover_files(base)
                        job["output_bytes"] = sum(p.stat().st_size for p in job["files"] if p.exists())
                        job["generated_count"] = 0
                        changed = True
                JOBS[job_id] = job
            except (ValueError, KeyError, TypeError, OSError):
                continue
        if changed:
            _save_jobs_locked()


@app.on_event("startup")
def restore_job_history():
    load_jobs()
    start_resource_monitor()


def stop_for_resource_limit(job_id: str, reason: str, message: str):
    """Stop one running Crunch process after a resource limit is reached."""
    with LOCK:
        job = JOBS.get(job_id)
        if not job or job.get("status") not in {"running", "stopping"}:
            return
        if job.get("stop_reason"):
            return
        process = job.get("process")
        pid = job.get("pid")
        job["status"] = "stopping"
        job["stop_requested"] = True
        job["stop_reason"] = reason
        job["error"] = reason
        job["message"] = message
        _save_jobs_locked()

    if process is not None:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=2)
    elif process_matches_job(pid, job["output_base"]):
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        for _ in range(40):
            if not process_matches_job(pid, job["output_base"]):
                break
            threading.Event().wait(0.1)
        if process_matches_job(pid, job["output_base"]):
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

    snapshot(job_id)


def monitor_resources():
    """Enforce per-job output and global free-space limits."""
    while not RESOURCE_MONITOR_STOP.wait(RESOURCE_MONITOR_INTERVAL):
        with LOCK:
            active = [
                (job_id, dict(job))
                for job_id, job in JOBS.items()
                if job.get("status") in {"running", "stopping"}
            ]

        try:
            free_bytes = shutil.disk_usage(OUTPUT_DIR).free
        except OSError:
            free_bytes = None

        if free_bytes is not None and free_bytes < MIN_FREE_DISK_BYTES:
            for job_id, _job in active:
                stop_for_resource_limit(
                    job_id,
                    "disk_space_low",
                    "Generation stopped because free disk space fell below the 256 MB safety reserve.",
                )
            continue

        for job_id, job in active:
            if job.get("status") != "running":
                continue
            try:
                output_bytes = current_size(job["output_base"])
            except OSError:
                continue
            if output_bytes >= MAX_JOB_OUTPUT_BYTES:
                stop_for_resource_limit(
                    job_id,
                    "output_limit_reached",
                    "Generation stopped after reaching the 500 MB per-job output limit. Partial files were preserved.",
                )


def start_resource_monitor():
    """Start a single background resource-monitor thread."""
    global RESOURCE_MONITOR_THREAD
    if RESOURCE_MONITOR_THREAD is None or not RESOURCE_MONITOR_THREAD.is_alive():
        RESOURCE_MONITOR_STOP.clear()
        RESOURCE_MONITOR_THREAD = threading.Thread(
            target=monitor_resources,
            name="passguard-resource-monitor",
            daemon=True,
        )
        RESOURCE_MONITOR_THREAD.start()


class JobConfig(BaseModel):
    pattern_type: str
    min_length: int = Field(7, ge=1, le=32)
    max_length: int = Field(7, ge=1, le=32)
    template: str = Field("", max_length=64)
    prefix: str = Field("", max_length=32)
    suffix: str = Field("", max_length=32)
    lowercase: bool = True
    uppercase: bool = True
    digits: bool = True
    symbols: bool = False
    symbol_set: str = Field("!@#$%", max_length=32)
    word_tokens: list[str] = Field(default_factory=list, max_length=16)
    split_mb: int = Field(100, ge=1, le=2048)
    output_name: str = Field("passguard-wordlist", min_length=1, max_length=48)
    duplicate_limit: str = "unlimited"


def require_token(authorization: str | None):
    if not TOKEN:
        raise HTTPException(503, "Agent token is not configured")
    if not secrets.compare_digest(authorization or "", f"Bearer {TOKEN}"):
        raise HTTPException(401, "Invalid agent token")


def clean_name(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", value):
        raise HTTPException(422, "Invalid output name")
    return value


def charset_for(cfg: JobConfig) -> str:
    presets = {
        "lowercase": (True, False, False, False),
        "uppercase": (False, True, False, False),
        "digits": (False, False, True, False),
        "symbols": (False, False, False, True),
        "lower_digits": (True, False, True, False),
        "upper_digits": (False, True, True, False),
        "mixed": (True, True, True, False),
        "all": (True, True, True, True),
    }
    low, up, num, sym = presets.get(
        cfg.pattern_type, (cfg.lowercase, cfg.uppercase, cfg.digits, cfg.symbols)
    )
    chars = ""
    if low:
        chars += "abcdefghijklmnopqrstuvwxyz"
    if up:
        chars += "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    if num:
        chars += "0123456789"
    if sym:
        chars += cfg.symbol_set
    chars = "".join(dict.fromkeys(chars))
    if not chars or any(c.isspace() for c in chars):
        raise HTTPException(422, "Select at least one valid non-whitespace character")
    return chars


def build_command(cfg: JobConfig, output_base: Path):
    if cfg.min_length > cfg.max_length:
        raise HTTPException(422, "Minimum length cannot exceed maximum length")
    cmd = [CRUNCH_BIN]
    if cfg.pattern_type == "word_permutation":
        if not cfg.word_tokens or any(
            not re.fullmatch(r"[A-Za-z0-9._-]{1,32}", word) for word in cfg.word_tokens
        ):
            raise HTTPException(422, "Invalid word permutation tokens")
        cmd += ["1", str(len(cfg.word_tokens)), "-p", *cfg.word_tokens]
    elif cfg.pattern_type == "template":
        if not re.fullmatch(r"[A-Za-z0-9@,%^._+-]{1,64}", cfg.template) or not any(
            marker in cfg.template for marker in "@,%^"
        ):
            raise HTTPException(422, "Template must contain Crunch placeholders @ , % or ^")
        cmd += [str(len(cfg.template)), str(len(cfg.template)), "-t", cfg.template]
    else:
        charset = charset_for(cfg)
        if cfg.prefix or cfg.suffix:
            if cfg.min_length != cfg.max_length:
                raise HTTPException(
                    422,
                    "Fixed prefix/suffix currently require equal minimum and maximum generated lengths",
                )
            generated_length = cfg.min_length
            total_length = len(cfg.prefix) + generated_length + len(cfg.suffix)
            if total_length > 32:
                raise HTTPException(
                    422,
                    "Total generated password length, including prefix and suffix, cannot exceed 32 characters",
                )
            pattern = cfg.prefix + "@" * generated_length + cfg.suffix
            cmd += [str(total_length), str(total_length), charset, "-t", pattern]
        else:
            cmd += [str(cfg.min_length), str(cfg.max_length), charset]
    if cfg.duplicate_limit != "unlimited":
        cmd += ["-d", f"{cfg.duplicate_limit}@"]
    # Keep individual output chunks bounded so the background monitor can
    # enforce the total per-job cap with limited overshoot.
    effective_split_mb = min(cfg.split_mb, MAX_SPLIT_MB)
    cmd += ["-b", f"{effective_split_mb}mb", "-o", "START"]
    return cmd


def discover_files(base: Path):
    job_dir = base.parent
    return sorted(
        (path for path in job_dir.glob("*.txt") if path.is_file()),
        key=lambda path: path.name,
    )


def current_size(base: Path):
    return sum(path.stat().st_size for path in discover_files(base) if path.exists())


def count_lines(files):
    total = 0
    for path in files:
        try:
            with path.open("rb") as stream:
                for _ in stream:
                    total += 1
        except OSError:
            pass
    return total


def recover_legacy_job(job_id: str):
    """Recover completed output from both the old flat-file and directory layouts."""
    try:
        parsed_id = uuid.UUID(job_id)
    except ValueError:
        raise HTTPException(422, "Invalid job ID")

    suffix = str(parsed_id)[:8]
    directory_matches = [
        path for path in OUTPUT_DIR.glob(f"*_{suffix}")
        if path.is_dir() and path.resolve().parent == OUTPUT_DIR
    ]

    # Before per-job directories were introduced, Crunch wrote files directly
    # into OUTPUT_DIR using <name>_<uuid8>.txt and numbered .txt.N chunks.
    flat_matches = []
    flat_pattern = re.compile(
        rf"^(?P<name>[A-Za-z0-9_-]{{1,48}})_{re.escape(suffix)}\.txt(?:\.\d+)?$"
    )
    for path in OUTPUT_DIR.glob(f"*_{suffix}.txt*"):
        if not path.is_file() or path.resolve().parent != OUTPUT_DIR:
            continue
        if flat_pattern.fullmatch(path.name):
            flat_matches.append(path.resolve())

    flat_names = {
        flat_pattern.fullmatch(path.name).group("name")
        for path in flat_matches
    }
    if len(directory_matches) > 1 or len(flat_names) > 1 or (directory_matches and flat_matches):
        raise HTTPException(409, "Multiple matching legacy job outputs found")

    if directory_matches:
        job_dir = directory_matches[0].resolve()
        files = discover_files(job_dir / "START")
        if not files:
            raise HTTPException(404, "No saved job record or generated output was found")
        output_name = job_dir.name.rsplit("_", 1)[0]
        output_base = job_dir / "START"
        created_timestamp = job_dir.stat().st_mtime
    elif flat_matches:
        flat_matches.sort(key=lambda path: path.name)
        first_match = flat_pattern.fullmatch(flat_matches[0].name)
        output_name = first_match.group("name")
        files = flat_matches
        output_base = OUTPUT_DIR / f"{output_name}_{suffix}.txt"
        created_timestamp = min(path.stat().st_mtime for path in files)
    else:
        raise HTTPException(404, "Job not found")

    # Legacy output has no persisted exit code; report it as recovered output.
    job = {
        "process": None,
        "pid": None,
        "status": "completed",
        "created_at": datetime.fromtimestamp(created_timestamp, timezone.utc).isoformat(),
        "finished_at": datetime.fromtimestamp(max(p.stat().st_mtime for p in files), timezone.utc).isoformat(),
        "message": "Existing Crunch output recovered after agent restart; original exit code is unavailable.",
        "output_name": output_name,
        "output_base": output_base,
        "files": files,
        "generated_count": count_lines(files),
        "output_bytes": sum(p.stat().st_size for p in files),
        "stop_requested": False,
        "return_code": None,
    }
    with LOCK:
        JOBS[job_id] = job
        _save_jobs_locked()
    return job


def snapshot(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
    if not job:
        job = recover_legacy_job(job_id)

    changed = False
    with LOCK:
        proc = job.get("process")
        status = job.get("status")
        if status in {"running", "stopping"}:
            if proc is not None:
                rc = proc.poll()
                process_alive = rc is None
            else:
                process_alive = process_matches_job(job.get("pid"), job["output_base"])
                rc = None
            if not process_alive:
                was_stopping = job.get("stop_requested") or status == "stopping"
                if proc is not None:
                    rc = proc.returncode
                job["status"] = "completed" if rc == 0 else ("stopped" if was_stopping else "failed")
                job["return_code"] = rc
                job["finished_at"] = utc_now()
                job["message"] = (
                    "Crunch generation completed."
                    if rc == 0
                    else (
                        "Generation stopped because the 500 MB output limit was reached."
                        if job.get("stop_reason") == "output_limit_reached"
                        else (
                            "Generation stopped because the disk-space safety reserve was reached."
                            if job.get("stop_reason") == "disk_space_low"
                            else ("Crunch generation stopped." if was_stopping else "Crunch process ended or was interrupted.")
                        )
                    )
                )
                job["files"] = discover_files(job["output_base"])
                job["output_bytes"] = sum(p.stat().st_size for p in job["files"] if p.exists())
                job["generated_count"] = count_lines(job["files"]) if rc == 0 else 0
                changed = True

        files = list(job.get("files", []))
        if job["status"] in {"completed", "failed", "stopped"}:
            output_bytes = sum(path.stat().st_size for path in files if path.exists())
        else:
            output_bytes = current_size(job["output_base"])
        result = {
            "id": job_id,
            "status": job["status"],
            "created_at": job["created_at"],
            "message": job["message"],
            "generated_count": job.get("generated_count", 0),
            "output_bytes": output_bytes,
            "progress_percent": None,
            "output_name": job["output_name"],
            "error": job.get("error"),
        }
        if changed:
            _save_jobs_locked()
    return result


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "PassGuard Crunch Agent 1.1",
        "crunch_available": Path(CRUNCH_BIN).exists() or shutil.which(CRUNCH_BIN) is not None,
    }


@app.post("/jobs", status_code=202)
def create_job(cfg: JobConfig, authorization: str | None = Header(default=None)):
    require_token(authorization)
    if not (Path(CRUNCH_BIN).exists() or shutil.which(CRUNCH_BIN)):
        raise HTTPException(503, "Crunch executable not found. Install crunch and verify CRUNCH_BIN.")
    name = clean_name(cfg.output_name)
    job_id = str(uuid.uuid4())
    job_dir = (OUTPUT_DIR / f"{name}_{job_id[:8]}").resolve()
    if job_dir.parent != OUTPUT_DIR:
        raise HTTPException(422, "Invalid output path")
    base = job_dir / "START"
    command = build_command(cfg, base)

    # Serialize admission checks and process creation to prevent concurrent
    # requests from exceeding the configured job count or disk-space budget.
    with LOCK:
        active_jobs = [
            job for job in JOBS.values()
            if job.get("status") in {"running", "stopping"}
        ]
        if len(active_jobs) >= MAX_CONCURRENT_JOBS:
            raise HTTPException(
                429,
                "The Kali agent already has the maximum of 2 concurrent Crunch jobs.",
            )

        remaining_reserved = 0
        for active_job in active_jobs:
            try:
                used = current_size(active_job["output_base"])
            except OSError:
                used = 0
            remaining_reserved += max(0, MAX_JOB_OUTPUT_BYTES - used)

        try:
            free_bytes = shutil.disk_usage(OUTPUT_DIR).free
        except OSError as exc:
            raise HTTPException(503, "Unable to check available disk space.") from exc

        required_bytes = (
            MAX_JOB_OUTPUT_BYTES + remaining_reserved + MIN_FREE_DISK_BYTES
        )
        if free_bytes < required_bytes:
            raise HTTPException(
                507,
                "Insufficient free disk space for another Crunch job and the required 256 MB safety reserve.",
            )

        job_dir.mkdir(parents=False, exist_ok=False)
        try:
            process = subprocess.Popen(
                command,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                shell=False,
                cwd=str(job_dir),
            )
        except OSError as exc:
            try:
                job_dir.rmdir()
            except OSError:
                pass
            raise HTTPException(500, f"Could not start Crunch: {exc}") from exc

        JOBS[job_id] = {
            "process": process,
            "pid": process.pid,
            "status": "running",
            "created_at": utc_now(),
            "message": "Crunch process started in Kali Linux.",
            "output_name": name,
            "output_base": base,
            "files": [],
            "generated_count": 0,
            "output_bytes": 0,
            "stop_requested": False,
            "stop_reason": None,
            "error": None,
            "return_code": None,
            "command_display": "crunch " + " ".join(command[1:]),
        }
        _save_jobs_locked()
    return snapshot(job_id)


@app.get("/jobs/{job_id}")
def get_job(job_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    return snapshot(job_id)


@app.post("/jobs/{job_id}/stop")
def stop_job(job_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    with LOCK:
        job = JOBS.get(job_id)
    if not job:
        job = recover_legacy_job(job_id)
    with LOCK:
        if job.get("status") not in {"running", "stopping"}:
            return snapshot(job_id)
        process = job.get("process")
        pid = job.get("pid")
        if process is not None and process.poll() is None:
            job["status"] = "stopping"
            job["stop_requested"] = True
            job["stop_reason"] = "user_requested"
            job["message"] = "Stop signal sent to Crunch."
            process.terminate()
            try:
                process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=2)
        elif process_matches_job(pid, job["output_base"]):
            job["status"] = "stopping"
            job["stop_requested"] = True
            job["stop_reason"] = "user_requested"
            job["message"] = "Stop signal sent to Crunch."
            try:
                os.kill(pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
        _save_jobs_locked()
    return snapshot(job_id)


@app.get("/jobs/{job_id}/download")
def download_job(job_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    state = snapshot(job_id)
    partial_download_allowed = (
        state["status"] == "stopped"
        and state.get("error") in {"output_limit_reached", "disk_space_low"}
    )
    if state["status"] != "completed" and not partial_download_allowed:
        raise HTTPException(409, "Only completed jobs or resource-limited jobs with preserved output can be downloaded")
    with LOCK:
        job = JOBS[job_id]
        files = list(job.get("files", []))
        output_base = job["output_base"]
    valid_files = [
        path for path in files
        if path.is_file() and path.parent == output_base.parent and (path.suffix.lower() == ".txt" or re.fullmatch(re.escape(output_base.name) + r"\.\d+", path.name))
    ]
    if not valid_files:
        raise HTTPException(404, "No valid output files found")
    archive = OUTPUT_DIR / f"{job_id}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED) as archive_file:
        for path in valid_files:
            archive_file.write(path, arcname=path.name)
    size = archive.stat().st_size
    if size > MAX_DOWNLOAD_BYTES:
        archive.unlink(missing_ok=True)
        raise HTTPException(
            413,
            "Output archive exceeds the 80 MB API download cap. Retrieve the files from the Kali output directory or reduce the generation size.",
        )
    return {
        "content_base64": base64.b64encode(archive.read_bytes()).decode("ascii"),
        "file_name": archive.name,
        "size": size,
    }


@app.delete("/jobs/{job_id}")
def delete_job(job_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    try:
        parsed_id = uuid.UUID(job_id)
    except ValueError:
        raise HTTPException(422, "Invalid job ID")

    with LOCK:
        job = JOBS.get(job_id)
    if job:
        with LOCK:
            process = job.get("process")
            if process is not None and process.poll() is None:
                raise HTTPException(409, "Cannot delete a running job. Stop it first.")
            if job.get("status") in {"running", "stopping"} and process_matches_job(
                job.get("pid"), job["output_base"]
            ):
                raise HTTPException(409, "Cannot delete a running job. Stop it first.")

    suffix = str(parsed_id)[:8]
    directory_matches = [
        path for path in OUTPUT_DIR.glob(f"*_{suffix}")
        if path.is_dir() and path.resolve().parent == OUTPUT_DIR
    ]
    flat_pattern = re.compile(
        rf"^[A-Za-z0-9_-]{{1,48}}_{re.escape(suffix)}\.txt(?:\.\d+)?$"
    )
    flat_matches = [
        path.resolve()
        for path in OUTPUT_DIR.glob(f"*_{suffix}.txt*")
        if path.is_file()
        and path.resolve().parent == OUTPUT_DIR
        and flat_pattern.fullmatch(path.name)
    ]
    flat_names = {
        re.fullmatch(rf"([A-Za-z0-9_-]{{1,48}})_{re.escape(suffix)}\.txt(?:\.\d+)?", path.name).group(1)
        for path in flat_matches
    }
    if len(directory_matches) > 1 or len(flat_names) > 1 or (directory_matches and flat_matches):
        raise HTTPException(409, "Multiple matching legacy job outputs found.")
    if directory_matches:
        shutil.rmtree(directory_matches[0])
    for path in flat_matches:
        path.unlink(missing_ok=True)

    archive = OUTPUT_DIR / f"{parsed_id}.zip"
    if archive.is_file() and archive.resolve().parent == OUTPUT_DIR:
        archive.unlink()
    with LOCK:
        JOBS.pop(job_id, None)
        _save_jobs_locked()
    return {"deleted": True, "job_id": job_id}
