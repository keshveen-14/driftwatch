"""Accounts and sessions (standard library only).

* Passwords are hashed with scrypt and a random per-user salt.
* A session is a random token. Only its SHA-256 is stored, so a leaked database cannot be replayed.
* The token travels in an HttpOnly, SameSite=Lax cookie.
* Repeated failed logins for one email/IP pair are throttled.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException, Request

COOKIE = "dw_session"
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")
SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    pw_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);
"""


def hash_password(password: str, *, n: int = 2 ** 14, r: int = 8, p: int = 1) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, dklen=32)
    return f"scrypt${n}${r}${p}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, digest = stored.split("$")
        got = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(got, bytes.fromhex(digest))
    except (ValueError, TypeError):
        return False


class AuthError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status, self.message = status, message


def _now() -> datetime:
    return datetime.now(timezone.utc)


class UserStore:
    def __init__(self, path: Path | str, session_days: int = 14):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._lock = threading.Lock()
        self._fails: dict[str, list[float]] = {}
        self.session_days = session_days
        with self._lock:
            self._conn.executescript(SCHEMA)
            self._conn.commit()

    # -- validation
    @staticmethod
    def clean(email: str, password: str, name: str | None = None):
        email = (email or "").strip().lower()
        if not EMAIL_RE.match(email):
            raise AuthError(422, "Enter a valid email address.")
        if len(password or "") < 8:
            raise AuthError(422, "Use a password of at least 8 characters.")
        if len(password) > 200:
            raise AuthError(422, "That password is too long.")
        if name is not None:
            name = " ".join(name.split())
            if not 1 <= len(name) <= 60:
                raise AuthError(422, "Enter your name (up to 60 characters).")
        return email, name

    # -- accounts
    def register(self, email: str, password: str, name: str) -> dict:
        email, name = self.clean(email, password, name)
        pw = hash_password(password)
        with self._lock:
            try:
                cur = self._conn.execute(
                    "INSERT INTO users (email, name, pw_hash, created_at) VALUES (?,?,?,?)",
                    (email, name, pw, _now().isoformat()))
                self._conn.commit()
            except sqlite3.IntegrityError:
                raise AuthError(409, "An account with this email already exists. Try logging in.")
        return {"id": cur.lastrowid, "email": email, "name": name}

    def _throttled(self, key: str) -> bool:
        now = time.time()
        recent = [t for t in self._fails.get(key, []) if now - t < 600]
        self._fails[key] = recent
        return len(recent) >= 5

    def authenticate(self, email: str, password: str, ip: str = "") -> dict:
        email = (email or "").strip().lower()
        key = f"{email}|{ip}"
        if self._throttled(key):
            raise AuthError(429, "Too many failed attempts. Wait a few minutes and try again.")
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        # verify even for unknown emails so response time does not reveal which emails exist
        ok = verify_password(password or "", row["pw_hash"] if row else hash_password("x", n=2 ** 10))
        if not row or not ok:
            self._fails.setdefault(key, []).append(time.time())
            raise AuthError(401, "Email or password is incorrect.")
        self._fails.pop(key, None)
        return {"id": row["id"], "email": row["email"], "name": row["name"]}

    # -- sessions
    @staticmethod
    def _digest(token: str) -> str:
        return hashlib.sha256(token.encode()).hexdigest()

    def create_session(self, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        expires = (_now() + timedelta(days=self.session_days)).isoformat()
        with self._lock:
            self._conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(),))
            self._conn.execute("INSERT INTO sessions VALUES (?,?,?)", (self._digest(token), user_id, expires))
            self._conn.commit()
        return token

    def user_for(self, token: str | None) -> dict | None:
        if not token:
            return None
        with self._lock:
            row = self._conn.execute(
                "SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id "
                "WHERE s.token_hash=?", (self._digest(token),)).fetchone()
        if not row or row["expires_at"] < _now().isoformat():
            return None
        return {"id": row["id"], "email": row["email"], "name": row["name"]}

    def end_session(self, token: str | None):
        if token:
            with self._lock:
                self._conn.execute("DELETE FROM sessions WHERE token_hash=?", (self._digest(token),))
                self._conn.commit()


def require_user(request: Request) -> dict:
    user = request.app.state.users.user_for(request.cookies.get(COOKIE))
    if not user:
        raise HTTPException(401, "Log in to continue.")
    return user
