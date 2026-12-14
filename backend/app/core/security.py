import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt

from app.core.config import settings

PBKDF2_ITERATIONS = 310_000


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), PBKDF2_ITERATIONS
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2-HMAC-SHA256 hash."""
    try:
        scheme, iter_str, salt, digest_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations
        )
        return hmac.compare_digest(candidate.hex(), digest_hex)
    except Exception:
        return False


def create_access_token(user_id: str, role: str, email: str) -> str:
    """Issue a signed JWT access token bound to user_id and authoritative role."""
    now = datetime.now(timezone.utc)
    payload: Dict[str, Any] = {
        "sub": user_id,
        "role": role,
        "email": email,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Verify and decode a JWT access token."""
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )


def generate_reset_token() -> tuple[str, str]:
    """Generate a (raw_token, sha256_hash) pair for password reset flows."""
    raw = secrets.token_urlsafe(32)
    hashed = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return raw, hashed


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_signed_download_token(document_id: str, user_id: str, expires_seconds: int = 120) -> tuple[str, int]:
    """Create a short-lived HMAC token authorizing download of a specific private document."""
    expires_at = int((datetime.now(timezone.utc) + timedelta(seconds=expires_seconds)).timestamp())
    msg = f"{document_id}:{user_id}:{expires_at}".encode("utf-8")
    sig = hmac.new(settings.signed_url_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return sig, expires_at


def verify_signed_download_token(document_id: str, user_id: str, expires_at: int, signature: str) -> bool:
    """Verify signature and expiry for a private document download URL."""
    now_ts = int(datetime.now(timezone.utc).timestamp())
    if now_ts > expires_at:
        return False
    msg = f"{document_id}:{user_id}:{expires_at}".encode("utf-8")
    expected = hmac.new(settings.signed_url_secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
