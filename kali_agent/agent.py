#!/usr/bin/env python3
"""PassGuard's authenticated local Crunch execution agent for Kali Linux.

Expose this service only on a VirtualBox host-only network. Do not port-forward it
or bind it to a public interface. It accepts constrained wordlist-generation jobs.
"""
import base64
import glob
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

TOKEN = os.environ.get("PASSGUARD_KALI_AGENT_TOKEN", "")
CRUNCH_BIN = os.environ.get("CRUNCH_BIN", shutil.which("crunch") or "/usr/bin/crunch")
OUTPUT_DIR = Path(os.environ.get("PASSGUARD_CRUNCH_OUTPUT", str(Path.home() / "passguard-wordlists"))).resolve()
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024
app = FastAPI(title="PassGuard Kali Crunch Agent", version="1.0.0")
JOBS = {}
LOCK = threading.Lock()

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
    if authorization != f"Bearer {TOKEN}":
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
    low, up, num, sym = presets.get(cfg.pattern_type, (cfg.lowercase, cfg.uppercase, cfg.digits, cfg.symbols))
    chars = ""
    if low: chars += "abcdefghijklmnopqrstuvwxyz"
    if up: chars += "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    if num: chars += "0123456789"
    if sym: chars += cfg.symbol_set
    # Keep only unique characters and reject whitespace/option-like data.
    chars = "".join(dict.fromkeys(chars))
    if not chars or any(c.isspace() for c in chars):
        raise HTTPException(422, "Select at least one valid non-whitespace character")
    return chars


def build_command(cfg: JobConfig, output_base: Path):
    if cfg.min_length > cfg.max_length:
        raise HTTPException(422, "Minimum length cannot exceed maximum length")
    cmd = [CRUNCH_BIN]
    if cfg.pattern_type == "word_permutation":
        if not cfg.word_tokens or any(not re.fullmatch(r"[A-Za-z0-9._-]{1,32}", w) for w in cfg.word_tokens):
            raise HTTPException(422, "Invalid word permutation tokens")
        cmd += ["1", str(len(cfg.word_tokens)), "-p", *cfg.word_tokens]
    elif cfg.pattern_type == "template":
        if not re.fullmatch(r"[A-Za-z0-9@,%^._+-]{1,64}", cfg.template) or not any(x in cfg.template for x in "@,%^"):
            raise HTTPException(422, "Template must contain Crunch placeholders @ , % or ^")
        # Crunch -t patterns have a fixed output width.
        cmd += [str(len(cfg.template)), str(len(cfg.template)), "-t", cfg.template]
    else:
        charset = charset_for(cfg)
        cmd += [str(cfg.min_length), str(cfg.max_length), charset]
        if cfg.prefix or cfg.suffix:
            if cfg.min_length != cfg.max_length:
                raise HTTPException(422, "Fixed prefix/suffix currently require equal minimum and maximum lengths")
            available = cfg.min_length - len(cfg.prefix) - len(cfg.suffix)
            if available < 1:
                raise HTTPException(422, "Prefix and suffix leave no positions for generated characters")
            pattern = cfg.prefix + "@" * available + cfg.suffix
            cmd += ["-t", pattern]
    if cfg.duplicate_limit != "unlimited":
        # Crunch's -d controls consecutive repetitions for a character class.
        # Apply the selected cap to lowercase-class repeats; it is not a global
        # per-character total-occurrence rule.
        cmd += ["-d", f"{cfg.duplicate_limit}@"]
    cmd += ["-b", f"{cfg.split_mb}mb", "-o", str(output_base)]
    return cmd


def snapshot(job_id: str):
    with LOCK:
        job = JOBS.get(job_id)
        if not job:
            raise HTTPException(404, "Job not found")
        proc = job.get("process")
        files = list(job.get("files", []))
        if proc and proc.poll() is not None and job["status"] in {"running", "stopping"}:
            rc = proc.returncode
            job["status"] = "completed" if rc == 0 else ("stopped" if job.get("stop_requested") else "failed")
            job["return_code"] = rc
            job["finished_at"] = datetime.now(timezone.utc).isoformat()
            job["message"] = "Crunch generation completed." if rc == 0 else f"Crunch exited with code {rc}."
            job["files"] = discover_files(job["output_base"])
            job["output_bytes"] = sum(p.stat().st_size for p in job["files"] if p.exists())
            job["generated_count"] = count_lines(job["files"]) if rc == 0 else 0
        files = list(job.get("files", []))
        output_bytes = sum(p.stat().st_size for p in files if p.exists()) if job["status"] in {"completed", "failed", "stopped"} else current_size(job["output_base"])
        return {
            "id": job_id, "status": job["status"], "created_at": job["created_at"],
            "message": job["message"], "generated_count": job.get("generated_count", 0),
            "output_bytes": output_bytes, "progress_percent": None,
            "output_name": job["output_name"], "error": job.get("error"),
        }


def discover_files(base: Path):
    # Crunch uses the requested path as the first split and appends numeric suffixes.
    return [Path(x) for x in sorted(glob.glob(str(base) + "*")) if Path(x).is_file() and Path(x).name.startswith(base.name)]


def current_size(base: Path):
    return sum(Path(x).stat().st_size for x in glob.glob(str(base) + "*") if Path(x).is_file())


def count_lines(files):
    total = 0
    for path in files:
        try:
            with path.open("rb") as stream:
                for _ in stream: total += 1
        except OSError:
            pass
    return total

@app.get("/health")
def health():
    return {"status": "ok", "version": "PassGuard Crunch Agent 1.0", "crunch_available": Path(CRUNCH_BIN).exists() or shutil.which(CRUNCH_BIN) is not None}

@app.post("/jobs", status_code=202)
def create_job(cfg: JobConfig, authorization: str | None = Header(default=None)):
    require_token(authorization)
    if not (Path(CRUNCH_BIN).exists() or shutil.which(CRUNCH_BIN)):
        raise HTTPException(503, "Crunch executable not found. Install crunch and verify CRUNCH_BIN.")
    name = clean_name(cfg.output_name)
    job_id = str(uuid.uuid4())
    base = (OUTPUT_DIR / f"{name}_{job_id[:8]}.txt").resolve()
    if base.parent != OUTPUT_DIR:
        raise HTTPException(422, "Invalid output path")
    command = build_command(cfg, base)
    try:
        process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, shell=False, cwd=str(OUTPUT_DIR))
    except OSError as exc:
        raise HTTPException(500, f"Could not start Crunch: {exc}") from exc
    with LOCK:
        JOBS[job_id] = {"process": process, "status": "running", "created_at": datetime.now(timezone.utc).isoformat(), "message": "Crunch process started in Kali Linux.", "output_name": name, "output_base": base, "files": [], "generated_count": 0, "stop_requested": False, "command_display": "crunch " + " ".join(command[1:])}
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
        if not job: raise HTTPException(404, "Job not found")
        process = job.get("process")
        if process and process.poll() is None:
            job["status"] = "stopping"; job["stop_requested"] = True
            process.terminate()
            try: process.wait(timeout=4)
            except subprocess.TimeoutExpired: process.kill()
            job["message"] = "Stop signal sent to Crunch."
    return snapshot(job_id)

@app.get("/jobs/{job_id}/download")
def download_job(job_id: str, authorization: str | None = Header(default=None)):
    require_token(authorization)
    state = snapshot(job_id)
    if state["status"] != "completed": raise HTTPException(409, "Job must complete successfully before download")
    with LOCK: job = JOBS[job_id]; files = list(job.get("files", []))
    if not files: raise HTTPException(404, "No output files found")
    archive = OUTPUT_DIR / f"{job_id}.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_STORED) as zf:
        for path in files: zf.write(path, arcname=path.name)
    size = archive.stat().st_size
    if size > MAX_DOWNLOAD_BYTES: raise HTTPException(413, "Output archive exceeds the 80 MB API download cap. Retrieve the files from the Kali output directory or reduce the generation size.")
    return {"content_base64": base64.b64encode(archive.read_bytes()).decode("ascii"), "file_name": archive.name, "size": size}
