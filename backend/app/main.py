import base64
import hashlib
import json
import os
import ipaddress
import socket
import re
import secrets
import sqlite3
import smtplib
import ssl
from urllib.parse import urlsplit
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path
from dotenv import load_dotenv
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
import hmac

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pwdlib import PasswordHash


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "passguard.db"

SESSION_COOKIE = "passguard_session"
SESSION_HOURS = 12
FRONTEND_PORT = 5173

def get_current_lan_ipv4():
    """Detect the IPv4 address selected by the active default network route."""
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("192.0.2.1", 80))
        address = probe.getsockname()[0]
        parsed = ipaddress.ip_address(address)
        if parsed.version == 4 and parsed.is_private and not parsed.is_loopback:
            return address
    except (OSError, ValueError):
        pass
    finally:
        probe.close()

    return None


def get_frontend_url():
    """Build a fresh frontend URL using the current LAN address."""
    override = os.getenv("PASSGUARD_FRONTEND_URL", "").strip().rstrip("/")
    if override:
        return override

    address = get_current_lan_ipv4()
    if address:
        return f"http://{address}:{FRONTEND_PORT}"

    return f"http://localhost:{FRONTEND_PORT}"
SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME", "").strip()
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
EMAIL_TOKEN_MINUTES = 15
RECOVERY_WINDOW_MINUTES = 60
RECOVERY_MAX_REQUESTS = 3
COOKIE_SECURE = os.getenv("PASSGUARD_COOKIE_SECURE", "false").strip().lower() in {"1", "true", "yes"}

password_hasher = PasswordHash.recommended()
# A single precomputed hash equalizes the expensive password-verification path
# for unknown usernames without hashing a new dummy password on every request.
DUMMY_PASSWORD_HASH = password_hasher.hash(secrets.token_urlsafe(32))

app = FastAPI(
    title="PassGuard API",
    description="Password Security Analyzer authentication and account API",
    version="1.0.0",
)

configured_frontend_origin = (
    os.getenv("PASSGUARD_FRONTEND_URL")
    or os.getenv("FRONTEND_ORIGIN")
    or "http://localhost:5173"
).rstrip("/")

origins = [
    configured_frontend_origin,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(origins)),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


# --------------------------------------------------
# CSRF PROTECTION: ORIGIN / REFERER VALIDATION
# --------------------------------------------------

def normalize_request_origin(value: str, *, is_referer: bool = False):
    """Return a normalized HTTP(S) origin, or None for an invalid value."""
    try:
        parsed = urlsplit(value)

        if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
            return None

        # Reject credentials embedded in a URL and malformed ports.
        if parsed.username is not None or parsed.password is not None:
            return None
        _ = parsed.port

        # An Origin header must contain only an origin. A Referer may include
        # a path, query string, and fragment; only its origin is compared.
        if not is_referer and (parsed.path or parsed.query or parsed.fragment):
            return None

        return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"
    except (TypeError, ValueError):
        return None


ALLOWED_ORIGINS = {
    normalized
    for configured_origin in origins
    if (normalized := normalize_request_origin(configured_origin)) is not None
}


def is_allowed_frontend_origin(request_origin: str) -> bool:
    """Allow configured local origins or the currently detected LAN frontend."""
    if request_origin in ALLOWED_ORIGINS:
        return True

    current_ip = get_current_lan_ipv4()
    if not current_ip:
        return False

    try:
        parsed = urlsplit(request_origin)
        return (
            parsed.scheme.lower() == "http"
            and parsed.hostname == current_ip
            and parsed.port == FRONTEND_PORT
        )
    except ValueError:
        return False


@app.middleware("http")
async def csrf_origin_protection(request: Request, call_next):
    # Safe methods and CORS preflight requests do not change application state.
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")

        if origin is not None:
            request_origin = normalize_request_origin(origin)
        else:
            referer = request.headers.get("referer")
            request_origin = (
                normalize_request_origin(referer, is_referer=True)
                if referer is not None
                else None
            )

        # Reject missing, malformed, or untrusted browser request origins.
        # Browser fetch requests from the configured frontend send Origin.
        if request_origin is None or not is_allowed_frontend_origin(request_origin):
            return Response(
                content="Forbidden: missing or untrusted request origin",
                status_code=403,
                media_type="text/plain",
            )

    return await call_next(request)


# --------------------------------------------------
# DATABASE
# --------------------------------------------------

@contextmanager
def get_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")

    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def utc_now():
    return datetime.now(timezone.utc)


def timestamp(value):
    return value.isoformat()


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)

    with get_db() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL COLLATE NOCASE UNIQUE,
                display_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_sessions_token
            ON sessions(token_hash)
        """)

        # --------------------------------------------------
        # LOGIN RATE LIMITING
        # --------------------------------------------------

        db.execute("""
            CREATE TABLE IF NOT EXISTS login_rate_limits (
                identifier_hash TEXT PRIMARY KEY,
                failed_attempts INTEGER NOT NULL DEFAULT 0,
                window_started TEXT NOT NULL,
                locked_until TEXT
            )
        """)

        # --------------------------------------------------
        # PASSWORD VAULT: ENCRYPTION METADATA
        # --------------------------------------------------

        db.execute("""
            CREATE TABLE IF NOT EXISTS vaults (
                user_id INTEGER PRIMARY KEY,
                salt TEXT NOT NULL,
                kdf_params TEXT NOT NULL,
                encrypted_check TEXT NOT NULL,
                check_iv TEXT NOT NULL,
                key_version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        # --------------------------------------------------
        # PASSWORD VAULT: ENCRYPTED CREDENTIAL ENTRIES
        # --------------------------------------------------

        db.execute("""
            CREATE TABLE IF NOT EXISTS vault_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                encrypted_data TEXT NOT NULL,
                iv TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_vault_entries_user
            ON vault_entries(user_id)
        """)

        # Per-user dashboard, analyzer and generator state. Vault data is stored
        # in separate tables and is intentionally excluded from workspace resets.
        db.execute("""
            CREATE TABLE IF NOT EXISTS workspace_data (
                user_id INTEGER NOT NULL,
                category TEXT NOT NULL CHECK(category IN ('dashboard','analyzer','generator')),
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (user_id, category),
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        # Create the first administrator only when credentials
        # are explicitly supplied through environment variables.
        admin_username = os.getenv("PASSGUARD_ADMIN_USERNAME")
        admin_password = os.getenv("PASSGUARD_ADMIN_PASSWORD")

        if admin_username and admin_password:
            existing = db.execute(
                "SELECT id FROM users WHERE username = ?",
                (admin_username.strip(),),
            ).fetchone()

            if not existing:
                if not re.fullmatch(r"[A-Za-z0-9_.-]{3,32}", admin_username.strip()):
                    raise RuntimeError("Invalid initial administrator username.")

                if len(admin_password) < 7:
                    raise RuntimeError("Initial administrator password must contain at least 7 characters.")

                db.execute("""
                    INSERT INTO users
                    (username, display_name, password_hash, role, is_active, created_at)
                    VALUES (?, ?, ?, 'admin', 1, ?)
                """, (
                    admin_username.strip(),
                    "Administrator",
                    password_hasher.hash(admin_password),
                    timestamp(utc_now()),
                ))

        # --------------------------------------------------
        # EMAIL AND ACCOUNT RECOVERY DATABASE MIGRATION
        # --------------------------------------------------

        existing_columns = {
            row["name"]
            for row in db.execute("PRAGMA table_info(users)").fetchall()
        }

        email_columns = {
            "email_encrypted": "TEXT",
            "email_lookup_hash": "TEXT",
            "email_verified": "INTEGER NOT NULL DEFAULT 0",
            "email_verified_at": "TEXT",
        }

        for column_name, column_type in email_columns.items():
            if column_name not in existing_columns:
                db.execute(
                    f"ALTER TABLE users ADD COLUMN {column_name} {column_type}"
                )

        db.execute("""
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lookup_hash
            ON users(email_lookup_hash)
            WHERE email_lookup_hash IS NOT NULL
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS email_verification_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                used_at TEXT,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_email_verification_user
            ON email_verification_tokens(user_id)
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                used_at TEXT,
                FOREIGN KEY(user_id) REFERENCES users(id)
                    ON DELETE CASCADE
            )
        """)

        db.execute("""
            CREATE INDEX IF NOT EXISTS idx_password_reset_user
            ON password_reset_tokens(user_id)
        """)

        db.execute("""
            CREATE TABLE IF NOT EXISTS recovery_rate_limits (
                identifier_hash TEXT PRIMARY KEY,
                request_count INTEGER NOT NULL DEFAULT 0,
                window_started TEXT NOT NULL
            )
        """)

        # Remove expired sessions.
        db.execute(
            "DELETE FROM sessions WHERE expires_at < ?",
            (timestamp(utc_now()),),
        )


@app.on_event("startup")
def startup():
    init_db()


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    display_name: str = Field(min_length=1, max_length=60)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=7, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class EmailRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)


class PasswordResetRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=7, max_length=128)


class ProfileUpdate(BaseModel):
    display_name: str = Field(min_length=1, max_length=60)


class PasswordUpdate(BaseModel):
    current_password: str
    new_password: str = Field(min_length=7, max_length=128)


class AdminCreateUser(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    display_name: str = Field(min_length=1, max_length=60)
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=7, max_length=128)
    role: str = "user"


class AdminUpdateUser(BaseModel):
    is_active: bool | None = None


class AdminUpdateEmail(BaseModel):
    email: str = Field(min_length=5, max_length=254)


# --------------------------------------------------
# SECURITY HELPERS
# --------------------------------------------------
# --------------------------------------------------
# EMAIL ENCRYPTION AND LOOKUP
# --------------------------------------------------

def get_email_encryption_key() -> bytes:
    key = os.getenv("PASSGUARD_EMAIL_ENCRYPTION_KEY")

    if not key:
        raise RuntimeError("Email encryption key is not configured.")

    try:
        Fernet(key.encode("utf-8"))
    except (ValueError, TypeError):
        raise RuntimeError("Email encryption key is invalid.")

    return key.encode("utf-8")


def get_email_lookup_key() -> bytes:
    encryption_key = get_email_encryption_key()

    return HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=None,
        info=b"PassGuard email lookup key v1",
    ).derive(encryption_key)


def normalize_email(email: str) -> str:
    return email.strip().casefold()


def encrypt_email(email: str) -> str:
    normalized = normalize_email(email)

    return Fernet(get_email_encryption_key()).encrypt(
        normalized.encode("utf-8")
    ).decode("utf-8")


def decrypt_email(encrypted_email: str) -> str:
    try:
        decrypted = Fernet(get_email_encryption_key()).decrypt(
            encrypted_email.encode("utf-8")
        )
        return decrypted.decode("utf-8")
    except (InvalidToken, ValueError, UnicodeDecodeError):
        raise RuntimeError("Stored email data could not be decrypted.")


def hash_email_for_lookup(email: str) -> str:
    normalized = normalize_email(email)

    return hmac.new(
        get_email_lookup_key(),
        normalized.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

def hash_token(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
# --------------------------------------------------
# EMAIL VERIFICATION TOKENS
# --------------------------------------------------

EMAIL_VERIFICATION_MINUTES = 15


def create_email_verification_token(db, user_id: int) -> str:
    # Invalidate previous unused verification tokens.
    db.execute("""
        UPDATE email_verification_tokens
        SET used_at = ?
        WHERE user_id = ? AND used_at IS NULL
    """, (timestamp(utc_now()), user_id))

    # Generate a cryptographically random token.
    token = secrets.token_urlsafe(32)

    # Store only its SHA-256 hash.
    db.execute("""
        INSERT INTO email_verification_tokens
        (user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?)
    """, (
        user_id,
        hash_token(token),
        timestamp(utc_now() + timedelta(minutes=EMAIL_VERIFICATION_MINUTES)),
        timestamp(utc_now()),
    ))

    # Return the original token for the email-delivery function.
    return token



def create_password_reset_token(db, user_id: int) -> str:
    db.execute("""
        UPDATE password_reset_tokens
        SET used_at = ?
        WHERE user_id = ? AND used_at IS NULL
    """, (timestamp(utc_now()), user_id))

    token = secrets.token_urlsafe(32)
    now = utc_now()
    db.execute("""
        INSERT INTO password_reset_tokens
        (user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?)
    """, (
        user_id,
        hash_token(token),
        timestamp(now + timedelta(minutes=EMAIL_TOKEN_MINUTES)),
        timestamp(now),
    ))
    return token


def send_email(recipient: str, subject: str, body: str) -> None:
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        raise RuntimeError("SMTP credentials are not configured.")

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = SMTP_USERNAME
    message["To"] = recipient
    message.set_content(body)

    context = ssl.create_default_context()
    with smtplib.SMTP_SSL(
        SMTP_HOST,
        SMTP_PORT,
        timeout=15,
        context=context
    ) as server:
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        server.send_message(message)


def send_verification_email(email: str, token: str) -> None:
    link = f"{get_frontend_url()}/verify-email?token={token}"
    send_email(
        email,
        "Verify your PassGuard email address",
        "Welcome to PassGuard.\n\n"
        "Verify your email address using the link below. This link expires in 15 minutes and can only be used once.\n\n"
        f"{link}\n\n"
        "If you did not create this account, you can ignore this message.",
    )


def send_password_reset_email(email: str, token: str) -> None:
    link = f"{get_frontend_url()}/reset-password?token={token}"
    send_email(
        email,
        "Reset your PassGuard password",
        "A password reset was requested for your PassGuard account.\n\n"
        "Choose a new password using the link below. This link expires in 15 minutes and can only be used once.\n\n"
        f"{link}\n\n"
        "If you did not request this, you can ignore this message. Your password has not been changed.",
    )


def recovery_identifier(email: str, client_ip: str) -> str:
    value = f"{normalize_email(email)}|{client_ip}"
    return hmac.new(
        get_email_lookup_key(), value.encode("utf-8"), hashlib.sha256
    ).hexdigest()


def enforce_recovery_rate_limit(db, identifier_hash: str) -> None:
    now = utc_now()
    row = db.execute(
        "SELECT request_count, window_started FROM recovery_rate_limits WHERE identifier_hash = ?",
        (identifier_hash,),
    ).fetchone()

    if row is None:
        db.execute(
            "INSERT INTO recovery_rate_limits (identifier_hash, request_count, window_started) VALUES (?, 1, ?)",
            (identifier_hash, timestamp(now)),
        )
        return

    started = datetime.fromisoformat(row["window_started"])
    if now - started >= timedelta(minutes=RECOVERY_WINDOW_MINUTES):
        db.execute(
            "UPDATE recovery_rate_limits SET request_count = 1, window_started = ? WHERE identifier_hash = ?",
            (timestamp(now), identifier_hash),
        )
        return

    if row["request_count"] >= RECOVERY_MAX_REQUESTS:
        raise HTTPException(status_code=429, detail="Too many requests. Please try again later.")

    db.execute(
        "UPDATE recovery_rate_limits SET request_count = request_count + 1 WHERE identifier_hash = ?",
        (identifier_hash,),
    )


def admin_public_user(row):
    result = public_user(row)
    encrypted_email = row["email_encrypted"] if "email_encrypted" in row.keys() else None
    result.update({
        "email": decrypt_email(encrypted_email) if encrypted_email else None,
        "email_verified": bool(row["email_verified"]) if "email_verified" in row.keys() else False,
        "email_verified_at": row["email_verified_at"] if "email_verified_at" in row.keys() else None,
    })
    return result
LOGIN_MAX_ATTEMPTS = 5
LOGIN_WINDOW_MINUTES = 15
LOGIN_LOCKOUT_MINUTES = 5


def get_login_identifier(username: str, client_ip: str) -> str:
    # Hash the identifier so usernames and IP addresses are not stored in
    # plaintext in the rate-limit table.
    normalized = username.strip().casefold()
    raw_identifier = f"{normalized}|{client_ip}"
    return hashlib.sha256(raw_identifier.encode("utf-8")).hexdigest()


def check_login_rate_limit(db, identifier_hash: str):
    now = utc_now()

    row = db.execute("""
        SELECT failed_attempts, window_started, locked_until
        FROM login_rate_limits
        WHERE identifier_hash = ?
    """, (identifier_hash,)).fetchone()

    if not row:
        return

    if row["locked_until"]:
        locked_until = datetime.fromisoformat(row["locked_until"])

        if now < locked_until:
            raise HTTPException(
                status_code=429,
                detail="Too many failed login attempts. Try again later."
            )

        # A completed lockout starts a fresh attempt window.
        db.execute("""
            DELETE FROM login_rate_limits
            WHERE identifier_hash = ?
        """, (identifier_hash,))
        return

    window_started = datetime.fromisoformat(row["window_started"])

    if now - window_started >= timedelta(minutes=LOGIN_WINDOW_MINUTES):
        db.execute("""
            DELETE FROM login_rate_limits
            WHERE identifier_hash = ?
        """, (identifier_hash,))


def record_failed_login(db, identifier_hash: str):
    now = utc_now()

    row = db.execute("""
        SELECT failed_attempts, window_started
        FROM login_rate_limits
        WHERE identifier_hash = ?
    """, (identifier_hash,)).fetchone()

    if not row:
        db.execute("""
            INSERT INTO login_rate_limits
            (identifier_hash, failed_attempts, window_started, locked_until)
            VALUES (?, 1, ?, NULL)
        """, (identifier_hash, timestamp(now)))
        return

    window_started = datetime.fromisoformat(row["window_started"])

    if now - window_started >= timedelta(minutes=LOGIN_WINDOW_MINUTES):
        db.execute("""
            UPDATE login_rate_limits
            SET failed_attempts = 1,
                window_started = ?,
                locked_until = NULL
            WHERE identifier_hash = ?
        """, (timestamp(now), identifier_hash))
        return

    attempts = row["failed_attempts"] + 1
    locked_until = (
        timestamp(now + timedelta(minutes=LOGIN_LOCKOUT_MINUTES))
        if attempts >= LOGIN_MAX_ATTEMPTS
        else None
    )

    db.execute("""
        UPDATE login_rate_limits
        SET failed_attempts = ?,
            locked_until = ?
        WHERE identifier_hash = ?
    """, (attempts, locked_until, identifier_hash))


def public_user(row):
    return {
        "id": row["id"],
        "username": row["username"],
        "display_name": row["display_name"],
        "role": row["role"],
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
    }


def validate_username(username):
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,32}", username):
        raise HTTPException(
            status_code=400,
            detail="Username must contain 3-32 letters, numbers, dots, underscores or hyphens.",
        )


def create_session(db, user_id, response):
    token = secrets.token_urlsafe(48)
    expiry = utc_now() + timedelta(hours=SESSION_HOURS)

    db.execute("""
        INSERT INTO sessions
        (user_id, token_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?)
    """, (
        user_id,
        hash_token(token),
        timestamp(expiry),
        timestamp(utc_now()),
    ))

    
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )



def get_current_user(request: Request):
    token = request.cookies.get(SESSION_COOKIE)

    if not token:
        raise HTTPException(status_code=401, detail="Please sign in.")

    with get_db() as db:
        row = db.execute("""
            SELECT users.*
            FROM sessions
            JOIN users ON users.id = sessions.user_id
            WHERE sessions.token_hash = ?
              AND sessions.expires_at > ?
              AND users.is_active = 1
        """, (hash_token(token), timestamp(utc_now()))).fetchone()

    if not row:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")

    return public_user(row)


def require_admin(user=Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Administrator access required.")

    return user


# --------------------------------------------------
# HEALTH
# --------------------------------------------------

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "application": "PassGuard API",
        "database": "SQLite",
    }


# --------------------------------------------------
# REGISTRATION
# --------------------------------------------------

@app.post("/api/auth/register", status_code=201)
def register(data: RegisterRequest):
    username = data.username.strip()
    display_name = data.display_name.strip()
    email = normalize_email(data.email)

    validate_username(username)
    if not display_name:
        raise HTTPException(status_code=400, detail="Display name is required.")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    email_lookup_hash = hash_email_for_lookup(email)
    encrypted_email = encrypt_email(email)

    try:
        with get_db() as db:
            existing_username = db.execute(
                "SELECT id FROM users WHERE username = ?", (username,)
            ).fetchone()
            if existing_username:
                raise HTTPException(status_code=409, detail="This username is already registered.")

            existing_email = db.execute(
                "SELECT id FROM users WHERE email_lookup_hash = ?", (email_lookup_hash,)
            ).fetchone()
            if existing_email:
                raise HTTPException(status_code=409, detail="This email address is already registered.")

            cursor = db.execute("""
                INSERT INTO users (
                    username, display_name, password_hash, role, is_active,
                    created_at, email_encrypted, email_lookup_hash, email_verified
                ) VALUES (?, ?, ?, 'user', 1, ?, ?, ?, 0)
            """, (
                username, display_name, password_hasher.hash(data.password),
                timestamp(utc_now()), encrypted_email, email_lookup_hash,
            ))
            token = create_email_verification_token(db, cursor.lastrowid)
            send_verification_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable. Please try again later.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send the verification email. Please try again later.") from exc

    return {"message": "Registration successful. Check your email for a verification link."}


@app.post("/api/auth/verify-email")
def verify_email(data: VerifyEmailRequest):
    now = timestamp(utc_now())
    with get_db() as db:
        token_row = db.execute("""
            SELECT id, user_id FROM email_verification_tokens
            WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
        """, (hash_token(data.token), now)).fetchone()

        if not token_row:
            raise HTTPException(status_code=400, detail="Verification link is invalid or expired.")

        user = db.execute(
            "SELECT id, email_encrypted FROM users WHERE id = ?",
            (token_row["user_id"],),
        ).fetchone()
        if not user or not user["email_encrypted"]:
            raise HTTPException(status_code=400, detail="Unable to verify this email address.")

        db.execute(
            "UPDATE users SET email_verified = 1, email_verified_at = ? WHERE id = ?",
            (now, user["id"]),
        )
        db.execute(
            "UPDATE email_verification_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
            (now, user["id"]),
        )

    return {"message": "Email address verified successfully. You can now sign in."}


@app.post("/api/auth/resend-verification")
def resend_verification(data: EmailRequest, request: Request):
    email = normalize_email(data.email)
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    client_ip = request.client.host if request.client else "unknown"
    generic = {"message": "If an eligible account exists, a verification email will be sent."}
    try:
        with get_db() as db:
            enforce_recovery_rate_limit(db, recovery_identifier(email, client_ip))
            row = db.execute(
                "SELECT id, email_encrypted, email_verified FROM users WHERE email_lookup_hash = ?",
                (hash_email_for_lookup(email),),
            ).fetchone()
            if row and row["email_encrypted"] and not row["email_verified"]:
                token = create_email_verification_token(db, row["id"])
                send_verification_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send email at this time.") from exc
    return generic


# --------------------------------------------------
# LOGIN
# --------------------------------------------------

@app.post("/api/auth/login")
def login(data: LoginRequest, request: Request, response: Response):
    username = data.username.strip()
    client_ip = request.client.host if request.client else "unknown"
    identifier_hash = get_login_identifier(username, client_ip)

    login_failed = False
    authenticated_user = None

    with get_db() as db:
        check_login_rate_limit(db, identifier_hash)

        row = db.execute(
            "SELECT * FROM users WHERE username = ?",
            (username,),
        ).fetchone()

        # Verify against a precomputed dummy hash for unknown usernames.
        # This avoids a large timing difference and avoids generating a new
        # Argon2 hash on every failed request.
        stored_hash = row["password_hash"] if row else DUMMY_PASSWORD_HASH
        password_valid = password_hasher.verify(data.password, stored_hash)

        if not row or not password_valid:
            record_failed_login(db, identifier_hash)
            login_failed = True
        elif not row["is_active"]:
            raise HTTPException(
                status_code=403,
                detail="This account is inactive."
            )
        elif row["email_encrypted"] and not row["email_verified"]:
            raise HTTPException(
                status_code=403,
                detail="Please verify your email address before signing in."
            )
        else:
            db.execute("""
                DELETE FROM login_rate_limits
                WHERE identifier_hash = ?
            """, (identifier_hash,))

            create_session(db, row["id"], response)
            authenticated_user = public_user(row)

    # Raise only after leaving get_db(), so the failed-attempt counter is
    # committed instead of being rolled back by the database context manager.
    if login_failed:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password."
        )

    return authenticated_user


# --------------------------------------------------
# PASSWORD RECOVERY
# --------------------------------------------------

@app.post("/api/auth/forgot-password")
def forgot_password(data: EmailRequest, request: Request):
    email = normalize_email(data.email)
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    client_ip = request.client.host if request.client else "unknown"
    generic = {"message": "If an eligible account exists, a password reset email will be sent."}
    try:
        with get_db() as db:
            enforce_recovery_rate_limit(db, recovery_identifier(email, client_ip))
            row = db.execute("""
                SELECT id, email_encrypted, email_verified
                FROM users WHERE email_lookup_hash = ?
            """, (hash_email_for_lookup(email),)).fetchone()
            if row and row["email_encrypted"] and row["email_verified"]:
                token = create_password_reset_token(db, row["id"])
                send_password_reset_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send email at this time.") from exc
    return generic


@app.post("/api/auth/reset-password")
def reset_password(data: PasswordResetRequest):
    now = timestamp(utc_now())
    with get_db() as db:
        token_row = db.execute("""
            SELECT id, user_id FROM password_reset_tokens
            WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
        """, (hash_token(data.token), now)).fetchone()
        if not token_row:
            raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")

        user = db.execute(
            "SELECT id, email_verified FROM users WHERE id = ?",
            (token_row["user_id"],),
        ).fetchone()
        if not user or not user["email_verified"]:
            raise HTTPException(status_code=400, detail="This account is not eligible for password recovery.")

        db.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (password_hasher.hash(data.new_password), user["id"]),
        )
        db.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
        db.execute("""
            UPDATE password_reset_tokens SET used_at = ?
            WHERE user_id = ? AND used_at IS NULL
        """, (now, user["id"]))

    return {"message": "Password reset successfully. Please sign in with your new password."}


# --------------------------------------------------
# CURRENT USER AND LOGOUT
# --------------------------------------------------

@app.get("/api/auth/me")
def current_user(user=Depends(get_current_user)):
    return user


@app.post("/api/auth/logout", status_code=204)
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)

    if token:
        with get_db() as db:
            db.execute(
                "DELETE FROM sessions WHERE token_hash = ?",
                (hash_token(token),),
            )

    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )
    response.status_code = 204
    response.body = b""
    return response


# --------------------------------------------------
# PROFILE
# --------------------------------------------------

@app.patch("/api/profile")
def update_profile(
    data: ProfileUpdate,
    user=Depends(get_current_user),
):
    display_name = data.display_name.strip()

    if not display_name:
        raise HTTPException(status_code=400, detail="Display name is required.")

    with get_db() as db:
        db.execute(
            "UPDATE users SET display_name = ? WHERE id = ?",
            (display_name, user["id"]),
        )

        updated = db.execute(
            "SELECT * FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()

    return public_user(updated)


@app.post("/api/profile/password")
def change_password(
    data: PasswordUpdate,
    request: Request,
    response: Response,
    user=Depends(get_current_user),
):
    token = request.cookies.get(SESSION_COOKIE)

    with get_db() as db:
        row = db.execute(
            "SELECT * FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()

        if not password_hasher.verify(
            data.current_password,
            row["password_hash"],
        ):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")

        if data.current_password == data.new_password:
            raise HTTPException(status_code=400, detail="Choose a different new password.")

        db.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (password_hasher.hash(data.new_password), user["id"]),
        )

        # Revoke all sessions after a password change.
        db.execute(
            "DELETE FROM sessions WHERE user_id = ?",
            (user["id"],),
        )

    response.delete_cookie(SESSION_COOKIE, path="/")

    return {"message": "Password updated. Please sign in again."}


# --------------------------------------------------
# ADMIN: LIST USERS
# --------------------------------------------------

@app.get("/api/users")
def list_users(admin=Depends(require_admin)):
    with get_db() as db:
        rows = db.execute("""
            SELECT id, username, display_name, role, is_active, created_at,
                   email_encrypted, email_verified, email_verified_at
            FROM users
            ORDER BY id DESC
        """).fetchall()

    return [admin_public_user(row) for row in rows]


# --------------------------------------------------
# ADMIN: CREATE USER
# --------------------------------------------------

@app.post("/api/users", status_code=201)
def admin_create_user(
    data: AdminCreateUser,
    admin=Depends(require_admin),
):
    username = data.username.strip()
    display_name = data.display_name.strip()
    email = normalize_email(data.email)

    validate_username(username)
    if not display_name:
        raise HTTPException(status_code=400, detail="Display name is required.")
    if data.role not in ("user", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role.")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    email_lookup_hash = hash_email_for_lookup(email)
    encrypted_email = encrypt_email(email)
    try:
        with get_db() as db:
            existing = db.execute(
                "SELECT id FROM users WHERE username = ?", (username,)
            ).fetchone()
            if existing:
                raise HTTPException(status_code=409, detail="This username already exists.")

            existing_email = db.execute(
                "SELECT id FROM users WHERE email_lookup_hash = ?", (email_lookup_hash,)
            ).fetchone()
            if existing_email:
                raise HTTPException(status_code=409, detail="This email address is already registered.")

            cursor = db.execute("""
                INSERT INTO users (
                    username, display_name, password_hash, role, is_active,
                    created_at, email_encrypted, email_lookup_hash, email_verified
                ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, 0)
            """, (
                username, display_name, password_hasher.hash(data.password),
                data.role, timestamp(utc_now()), encrypted_email, email_lookup_hash,
            ))
            token = create_email_verification_token(db, cursor.lastrowid)
            send_verification_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send the verification email.") from exc

    return {"message": "User created. A verification email has been sent."}


@app.post("/api/users/{user_id}/resend-verification")
def admin_resend_verification(user_id: int, admin=Depends(require_admin)):
    try:
        with get_db() as db:
            row = db.execute(
                "SELECT id, email_encrypted, email_verified FROM users WHERE id = ?",
                (user_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="User not found.")
            if not row["email_encrypted"]:
                raise HTTPException(status_code=400, detail="This user has no email address.")
            if row["email_verified"]:
                raise HTTPException(status_code=400, detail="This email address is already verified.")
            email = decrypt_email(row["email_encrypted"])
            token = create_email_verification_token(db, user_id)
            send_verification_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send the verification email.") from exc
    return {"message": "Verification email sent."}


@app.patch("/api/users/{user_id}/email")
def admin_update_user_email(
    user_id: int,
    data: AdminUpdateEmail,
    admin=Depends(require_admin),
):
    email = normalize_email(data.email)
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    lookup_hash = hash_email_for_lookup(email)
    encrypted = encrypt_email(email)
    try:
        with get_db() as db:
            target = db.execute(
                "SELECT id FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            if not target:
                raise HTTPException(status_code=404, detail="User not found.")

            duplicate = db.execute(
                "SELECT id FROM users WHERE email_lookup_hash = ? AND id != ?",
                (lookup_hash, user_id),
            ).fetchone()
            if duplicate:
                raise HTTPException(status_code=409, detail="This email address is already registered.")

            db.execute("""
                UPDATE users
                SET email_encrypted = ?, email_lookup_hash = ?,
                    email_verified = 0, email_verified_at = NULL
                WHERE id = ?
            """, (encrypted, lookup_hash, user_id))
            db.execute(
                "DELETE FROM sessions WHERE user_id = ?", (user_id,)
            )
            token = create_email_verification_token(db, user_id)
            send_verification_email(email, token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Email delivery is not configured or is temporarily unavailable.") from exc
    except (smtplib.SMTPException, OSError) as exc:
        raise HTTPException(status_code=503, detail="Unable to send the verification email.") from exc

    return {"message": "Email updated. The user must verify the new address before signing in."}


# --------------------------------------------------
# ADMIN: ACTIVATE / DEACTIVATE USER
# --------------------------------------------------

@app.patch("/api/users/{user_id}")
def update_user(
    user_id: int,
    data: AdminUpdateUser,
    admin=Depends(require_admin),
):
    if data.is_active is None:
        raise HTTPException(status_code=400, detail="No update provided.")

    with get_db() as db:
        target = db.execute(
            "SELECT * FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

        if not target:
            raise HTTPException(status_code=404, detail="User not found.")

        if target["id"] == admin["id"] and not data.is_active:
            raise HTTPException(status_code=400, detail="You cannot deactivate your own account.")

        if target["role"] == "admin" and not data.is_active:
            other_admin = db.execute("""
                SELECT COUNT(*) AS total FROM users
                WHERE role = 'admin' AND is_active = 1 AND id != ?
            """, (user_id,)).fetchone()["total"]

            if other_admin == 0:
                raise HTTPException(status_code=400, detail="Cannot deactivate the last active administrator.")

        db.execute(
            "UPDATE users SET is_active = ? WHERE id = ?",
            (int(data.is_active), user_id),
        )

        if not data.is_active:
            db.execute(
                "DELETE FROM sessions WHERE user_id = ?",
                (user_id,),
            )

    return {"message": "User status updated successfully."}


# --------------------------------------------------
# ADMIN: DELETE USER
# --------------------------------------------------

@app.delete("/api/users/{user_id}", status_code=204)
def delete_user(
    user_id: int,
    admin=Depends(require_admin),
):
    with get_db() as db:
        target = db.execute(
            "SELECT * FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

        if not target:
            raise HTTPException(status_code=404, detail="User not found.")

        if target["id"] == admin["id"]:
            raise HTTPException(status_code=400, detail="You cannot delete your own account.")

        if target["role"] == "admin":
            other_admin = db.execute("""
                SELECT COUNT(*) AS total FROM users
                WHERE role = 'admin' AND is_active = 1 AND id != ?
            """, (user_id,)).fetchone()["total"]

            if target["is_active"] and other_admin == 0:
                raise HTTPException(status_code=400, detail="Cannot delete the last active administrator.")

        db.execute("DELETE FROM users WHERE id = ?", (user_id,))

    return Response(status_code=204)


# --------------------------------------------------
# PASSWORD VAULT API
# --------------------------------------------------

class VaultSetupRequest(BaseModel):
    salt: str = Field(min_length=24, max_length=24)
    kdf_params: dict
    encrypted_check: str = Field(min_length=1, max_length=4096)
    check_iv: str = Field(min_length=16, max_length=16)


class VaultEntryRequest(BaseModel):
    encrypted_data: str = Field(min_length=1, max_length=90000)
    iv: str = Field(min_length=16, max_length=16)


def validate_vault_base64(value, expected_length=None, max_bytes=65536):
    try:
        decoded = base64.b64decode(value, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid encrypted data encoding.")

    if expected_length is not None and len(decoded) != expected_length:
        raise HTTPException(status_code=400, detail="Invalid cryptographic value length.")

    if len(decoded) > max_bytes:
        raise HTTPException(status_code=413, detail="Encrypted payload is too large.")

    return decoded


def validate_vault_iv(iv):
    validate_vault_base64(iv, expected_length=12, max_bytes=12)


def validate_vault_entry_iv(db, user_id, iv, exclude_entry_id=None):
    existing = db.execute(
        "SELECT check_iv FROM vaults WHERE user_id = ?",
        (user_id,),
    ).fetchone()

    if not existing:
        raise HTTPException(status_code=404, detail="Vault not found.")

    if existing["check_iv"] == iv:
        raise HTTPException(status_code=400, detail="A fresh encryption IV is required.")

    query = """
        SELECT id FROM vault_entries
        WHERE user_id = ? AND iv = ?
    """
    params = [user_id, iv]

    if exclude_entry_id is not None:
        query += " AND id != ?"
        params.append(exclude_entry_id)

    if db.execute(query, params).fetchone():
        raise HTTPException(status_code=400, detail="A fresh encryption IV is required.")


@app.post("/api/vault/setup", status_code=201)
def setup_vault(data: VaultSetupRequest, user=Depends(get_current_user)):
    validate_vault_base64(data.salt, expected_length=16, max_bytes=16)
    validate_vault_iv(data.check_iv)

    expected_params = {
        "algorithm": "Argon2id",
        "iterations": 3,
        "parallelism": 1,
        "memorySize": 65536,
        "hashLength": 32,
    }

    if data.kdf_params != expected_params:
        raise HTTPException(status_code=400, detail="Unsupported vault key-derivation settings.")

    validate_vault_base64(data.encrypted_check, max_bytes=3072)

    with get_db() as db:
        existing = db.execute(
            "SELECT user_id FROM vaults WHERE user_id = ?",
            (user["id"],),
        ).fetchone()

        if existing:
            raise HTTPException(status_code=409, detail="A vault already exists for this account.")

        now = timestamp(utc_now())

        db.execute("""
            INSERT INTO vaults (
                user_id, salt, kdf_params, encrypted_check,
                check_iv, key_version, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
        """, (
            user["id"],
            data.salt,
            __import__("json").dumps(expected_params, separators=(",", ":")),
            data.encrypted_check,
            data.check_iv,
            now,
            now,
        ))

    return {"message": "Password Vault created successfully."}


@app.get("/api/vault/status")
def vault_status(user=Depends(get_current_user)):
    with get_db() as db:
        row = db.execute("""
            SELECT salt, kdf_params, encrypted_check, check_iv, key_version
            FROM vaults
            WHERE user_id = ?
        """, (user["id"],)).fetchone()

    if not row:
        return {"configured": False}

    return {
        "configured": True,
        "salt": row["salt"],
        "kdf_params": __import__("json").loads(row["kdf_params"]),
        "encrypted_check": row["encrypted_check"],
        "check_iv": row["check_iv"],
        "key_version": row["key_version"],
    }


@app.get("/api/vault/entries")
def list_vault_entries(user=Depends(get_current_user)):
    with get_db() as db:
        rows = db.execute("""
            SELECT id, encrypted_data, iv, created_at, updated_at
            FROM vault_entries
            WHERE user_id = ?
            ORDER BY updated_at DESC, id DESC
        """, (user["id"],)).fetchall()

    return [dict(row) for row in rows]


@app.post("/api/vault/entries", status_code=201)
def create_vault_entry(
    data: VaultEntryRequest,
    user=Depends(get_current_user),
):
    validate_vault_iv(data.iv)
    validate_vault_base64(data.encrypted_data, max_bytes=65536)

    with get_db() as db:
        validate_vault_entry_iv(db, user["id"], data.iv)

        now = timestamp(utc_now())

        cursor = db.execute("""
            INSERT INTO vault_entries (
                user_id, encrypted_data, iv, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            user["id"],
            data.encrypted_data,
            data.iv,
            now,
            now,
        ))

        entry_id = cursor.lastrowid

    return {"id": entry_id, "message": "Encrypted vault entry saved."}


@app.put("/api/vault/entries/{entry_id}")
def update_vault_entry(
    entry_id: int,
    data: VaultEntryRequest,
    user=Depends(get_current_user),
):
    validate_vault_iv(data.iv)
    validate_vault_base64(data.encrypted_data, max_bytes=65536)

    with get_db() as db:
        entry = db.execute("""
            SELECT id FROM vault_entries
            WHERE id = ? AND user_id = ?
        """, (entry_id, user["id"])).fetchone()

        if not entry:
            raise HTTPException(status_code=404, detail="Vault entry not found.")

        validate_vault_entry_iv(
            db, user["id"], data.iv, exclude_entry_id=entry_id
        )

        db.execute("""
            UPDATE vault_entries
            SET encrypted_data = ?, iv = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
        """, (
            data.encrypted_data,
            data.iv,
            timestamp(utc_now()),
            entry_id,
            user["id"],
        ))

    return {"message": "Encrypted vault entry updated."}


@app.delete("/api/vault/entries/{entry_id}", status_code=204)
def delete_vault_entry(
    entry_id: int,
    user=Depends(get_current_user),
):
    with get_db() as db:
        cursor = db.execute("""
            DELETE FROM vault_entries
            WHERE id = ? AND user_id = ?
        """, (entry_id, user["id"]))

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Vault entry not found.")

    return Response(status_code=204)

# --------------------------------------------------
# USER WORKSPACE DATA (VAULT EXCLUDED)
# --------------------------------------------------

WORKSPACE_CATEGORIES = {"dashboard", "analyzer", "generator"}
WORKSPACE_DEFAULTS = {
    "dashboard": {"history": [], "lastAnalysis": None},
    "analyzer": {"history": [], "minLength": 8},
    "generator": {
        "settings": {
            "length": 20, "uppercase": True, "lowercase": True,
            "numbers": True, "symbols": True, "excludeAmbiguous": True,
        },
        "generatedCount": 0, "lastGeneratedAt": None,
    },
}

class WorkspaceDataInput(BaseModel):
    data: dict = Field(default_factory=dict)


def validate_workspace_category(category: str):
    if category not in WORKSPACE_CATEGORIES:
        raise HTTPException(status_code=404, detail="Workspace data category not found.")


def read_workspace_data(db, user_id: int):
    rows = db.execute(
        "SELECT category, data_json FROM workspace_data WHERE user_id = ?",
        (user_id,),
    ).fetchall()
    result = {key: value.copy() for key, value in WORKSPACE_DEFAULTS.items()}
    for row in rows:
        try:
            saved = json.loads(row["data_json"])
            if isinstance(saved, dict):
                result[row["category"]] = saved
        except (TypeError, json.JSONDecodeError):
            # A malformed preference record must not break login or the UI.
            continue
    return result


@app.get("/api/workspace/data")
def get_workspace_data(user=Depends(get_current_user)):
    with get_db() as db:
        return read_workspace_data(db, user["id"])


@app.put("/api/workspace/data/{category}")
def save_workspace_data(
    category: str, data: WorkspaceDataInput, user=Depends(get_current_user)
):
    validate_workspace_category(category)
    serialized = json.dumps(data.data, separators=(",", ":"), ensure_ascii=False)
    if len(serialized.encode("utf-8")) > 100_000:
        raise HTTPException(status_code=413, detail="Workspace data is too large.")

    # Never accept or persist actual generated/analyzed passwords. The frontend
    # sends only assessment metadata, generator settings and activity counters.
    forbidden_keys = {"password", "generatedpassword", "plaintext", "masterpassword"}
    def contains_secret(value):
        if isinstance(value, dict):
            return any(
                str(key).replace("_", "").lower() in forbidden_keys
                or contains_secret(item)
                for key, item in value.items()
            )
        if isinstance(value, list):
            return any(contains_secret(item) for item in value)
        return False

    if contains_secret(data.data):
        raise HTTPException(status_code=400, detail="Sensitive password fields cannot be saved in workspace data.")

    with get_db() as db:
        db.execute("""
            INSERT INTO workspace_data (user_id, category, data_json, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(user_id, category) DO UPDATE SET
                data_json = excluded.data_json, updated_at = excluded.updated_at
        """, (user["id"], category, serialized, timestamp(utc_now())))
    return {"message": f"{category.title()} data saved."}


@app.delete("/api/workspace/data/{category}")
def reset_workspace_category(category: str, user=Depends(get_current_user)):
    validate_workspace_category(category)
    with get_db() as db:
        db.execute(
            "DELETE FROM workspace_data WHERE user_id = ? AND category = ?",
            (user["id"], category),
        )
    return {"message": f"{category.title()} data erased."}


@app.delete("/api/workspace/data")
def reset_all_workspace_data(user=Depends(get_current_user)):
    # This table contains only dashboard/analyzer/generator data. Password Vault
    # metadata and encrypted credentials live in vaults/vault_entries and remain untouched.
    with get_db() as db:
        db.execute("DELETE FROM workspace_data WHERE user_id = ?", (user["id"],))
    return {"message": "Workspace data erased. Password Vault entries were preserved."}


# --------------------------------------------------
# CRUNCH ENGINE BRIDGE (authenticated Kali agent)
# --------------------------------------------------

import urllib.error
import urllib.request
import uuid

class CrunchJobRequest(BaseModel):
    pattern_type: str
    min_length: int = Field(default=7, ge=1, le=32)
    max_length: int = Field(default=7, ge=1, le=32)
    template: str = Field(default="", max_length=64)
    prefix: str = Field(default="", max_length=32)
    suffix: str = Field(default="", max_length=32)
    lowercase: bool = True
    uppercase: bool = True
    digits: bool = True
    symbols: bool = False
    symbol_set: str = Field(default="!@#$%", max_length=32)
    word_tokens: list[str] = Field(default_factory=list, max_length=16)
    split_mb: int = Field(default=100, ge=1, le=2048)
    output_name: str = Field(default="passguard-wordlist", min_length=1, max_length=48)
    duplicate_limit: str = "unlimited"

CRUNCH_AGENT_URL = os.getenv("PASSGUARD_KALI_AGENT_URL", "").rstrip("/")
CRUNCH_AGENT_TOKEN = os.getenv("PASSGUARD_KALI_AGENT_TOKEN", "")


def crunch_db_init():
    with get_db() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS crunch_jobs (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            agent_job_id TEXT NOT NULL,
            output_name TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        )""")
        db.execute("CREATE INDEX IF NOT EXISTS idx_crunch_jobs_user ON crunch_jobs(user_id, created_at DESC)")


def crunch_agent_request(path: str, method: str = "GET", payload=None):
    if not CRUNCH_AGENT_URL or not CRUNCH_AGENT_TOKEN:
        raise HTTPException(status_code=503, detail="Kali Crunch agent is not configured. Set PASSGUARD_KALI_AGENT_URL and PASSGUARD_KALI_AGENT_TOKEN, then restart the backend.")
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(
        f"{CRUNCH_AGENT_URL}{path}", data=body, method=method,
        headers={"Authorization": f"Bearer {CRUNCH_AGENT_TOKEN}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=8 if method == "GET" else 20) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:500]
        raise HTTPException(status_code=502, detail=f"Kali agent returned HTTP {exc.code}: {detail}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(status_code=503, detail="Cannot reach Kali Crunch agent. Check that the VM is running and its agent service is listening.") from exc


def crunch_job_for_user(job_id: str, user):
    with get_db() as db:
        row = db.execute("SELECT * FROM crunch_jobs WHERE id = ? AND user_id = ?", (job_id, user["id"])).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Crunch job not found.")
    return row


@app.get("/api/crunch/connection")
def crunch_connection(user=Depends(get_current_user)):
    try:
        data = crunch_agent_request("/health")
        return {"connected": True, "host": CRUNCH_AGENT_URL, "version": data.get("version", "Crunch agent"), "crunch_available": data.get("crunch_available", False)}
    except HTTPException as exc:
        return {"connected": False, "detail": exc.detail}


@app.post("/api/crunch/jobs", status_code=202)
def crunch_create_job(payload: CrunchJobRequest, user=Depends(get_current_user)):
    if payload.min_length > payload.max_length:
        raise HTTPException(status_code=422, detail="Minimum length cannot exceed maximum length.")
    allowed_types = {"charset", "template", "lowercase", "uppercase", "digits", "symbols", "lower_digits", "upper_digits", "mixed", "all", "word_permutation"}
    if payload.pattern_type not in allowed_types:
        raise HTTPException(status_code=422, detail="Unsupported pattern type.")
    if payload.pattern_type == "template":
        if not payload.template or not re.fullmatch(r"[A-Za-z0-9@,%^._+-]{1,64}", payload.template):
            raise HTTPException(status_code=422, detail="Template contains unsupported characters or is empty.")
        if not any(token in payload.template for token in "@,%^"):
            raise HTTPException(status_code=422, detail="Template must contain at least one Crunch placeholder: @ , % or ^.")
    if payload.pattern_type == "word_permutation" and (not payload.word_tokens or any(not re.fullmatch(r"[A-Za-z0-9._-]{1,32}", word) for word in payload.word_tokens)):
        raise HTTPException(status_code=422, detail="Provide 1-16 simple words using letters, digits, dot, underscore or hyphen.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", payload.output_name):
        raise HTTPException(status_code=422, detail="Output name may contain only letters, digits, underscores and hyphens.")
    if payload.duplicate_limit not in {"unlimited", "2", "3"}:
        raise HTTPException(status_code=422, detail="Invalid consecutive repeat limit.")
    agent = crunch_agent_request("/jobs", "POST", payload.model_dump() if hasattr(payload, "model_dump") else payload.dict())
    local_id = str(uuid.uuid4())
    now = timestamp(utc_now())
    crunch_db_init()
    with get_db() as db:
        db.execute("INSERT INTO crunch_jobs (id,user_id,agent_job_id,output_name,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
                   (local_id, user["id"], agent["id"], payload.output_name, agent.get("status", "queued"), now, now))
    return {**agent, "id": local_id, "output_name": payload.output_name}


@app.get("/api/crunch/jobs/{job_id}")
def crunch_get_job(job_id: str, user=Depends(get_current_user)):
    row = crunch_job_for_user(job_id, user)
    data = crunch_agent_request(f"/jobs/{row['agent_job_id']}")
    with get_db() as db:
        db.execute("UPDATE crunch_jobs SET status = ?, updated_at = ? WHERE id = ?", (data.get("status", row["status"]), timestamp(utc_now()), job_id))
    return {**data, "id": job_id, "output_name": row["output_name"]}


@app.post("/api/crunch/jobs/{job_id}/stop")
def crunch_stop_job(job_id: str, user=Depends(get_current_user)):
    row = crunch_job_for_user(job_id, user)
    data = crunch_agent_request(f"/jobs/{row['agent_job_id']}/stop", "POST", {})
    return {**data, "id": job_id, "output_name": row["output_name"]}


@app.get("/api/crunch/history")
def crunch_history(user=Depends(get_current_user)):
    crunch_db_init()
    with get_db() as db:
        rows = db.execute("SELECT * FROM crunch_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", (user["id"],)).fetchall()
    jobs = []
    for row in rows:
        try:
            data = crunch_agent_request(f"/jobs/{row['agent_job_id']}")
            jobs.append({**data, "id": row["id"], "output_name": row["output_name"]})
        except HTTPException:
            jobs.append({"id": row["id"], "output_name": row["output_name"], "status": row["status"], "created_at": row["created_at"], "message": "Kali agent currently unavailable."})
    return {"jobs": jobs}


@app.delete("/api/crunch/history")
def crunch_clear_history(user=Depends(get_current_user)):
    crunch_db_init()

    with get_db() as db:
        rows = db.execute(
            "SELECT * FROM crunch_jobs WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],)
        ).fetchall()

    deleted_count = 0
    preserved_count = 0
    terminal_statuses = {"completed", "failed", "stopped", "cancelled"}

    for row in rows:
        agent_job_id = row["agent_job_id"]

        # Verify the current status directly with Kali.
        # Never use an old SQLite status to authorize deletion.
        try:
            data = crunch_agent_request(
                f"/jobs/{agent_job_id}",
                method="GET"
            )
            status = (data.get("status") or "").strip().lower()
        except HTTPException:
            # Kali unavailable or job cannot be verified: preserve it.
            preserved_count += 1
            continue

        # Unknown, missing, queued, or active statuses are preserved.
        if status not in terminal_statuses:
            preserved_count += 1
            continue

        # Save only the status just verified by Kali.
        with get_db() as db:
            db.execute(
                "UPDATE crunch_jobs SET status = ?, updated_at = ? "
                "WHERE id = ? AND user_id = ?",
                (status, timestamp(utc_now()), row["id"], user["id"])
            )

        # Delete the job and its output from Kali.
        try:
            crunch_agent_request(
                f"/jobs/{agent_job_id}",
                method="DELETE"
            )
        except HTTPException:
            # Keep the local database record if remote deletion fails.
            preserved_count += 1
            continue

        # Delete the local record only after Kali confirms deletion.
        with get_db() as db:
            db.execute(
                "DELETE FROM crunch_jobs WHERE id = ? AND user_id = ?",
                (row["id"], user["id"])
            )

        deleted_count += 1

    return {
        "deleted_count": deleted_count,
        "preserved_count": preserved_count,
        "message": (
            "Completed Crunch history cleared. "
            "Active, unknown, or unverified jobs were preserved."
        )
    }


@app.get("/api/crunch/jobs/{job_id}/download")
def crunch_download(job_id: str, user=Depends(get_current_user)):
    row = crunch_job_for_user(job_id, user)
    data = crunch_agent_request(f"/jobs/{row['agent_job_id']}/download")
    return Response(content=base64.b64decode(data["content_base64"]), media_type="application/zip", headers={"Content-Disposition": f"attachment; filename=\"{data['file_name']}\""})

