"""JWT + Argon2id + 429 Brute-Force Shield + RFC 6238 TOTP 2FA + Recovery Codes."""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import threading
import time as _time

import jwt as pyjwt
import pyotp
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import Role
from app.models import AuditEntry, DemoUser, Notification

_hasher = PasswordHasher()

DEMO_ROLE_DEFAULTS: dict[Role, tuple[str, str, str]] = {
    Role.A1: ("etudiant@univ-annaba.dz", "Y. Meziane (Étudiant L2)", "Informatique"),
    Role.A2: ("mansouri@univ-annaba.dz", "Dr. F. Mansouri (Enseignant)", "Informatique"),
    Role.A3: ("benali@univ-annaba.dz", "Mme L. Benali (Personnel ATS)", "Faculté de Technologie"),
    Role.N1: ("deptinfo@univ-annaba.dz", "Chef Département Info", "Informatique"),
    Role.N2: ("doyen@univ-annaba.dz", "Doyen Faculté de Technologie", "Faculté de Technologie"),
    Role.N3: ("rectorat@univ-annaba.dz", "Rectorat — Patrimoine Central", "Rectorat UBMA"),
    Role.N4: ("labo@univ-annaba.dz", "Dr. K. Amrani (Dir. Labo LRI)", "Informatique"),
    Role.W1: ("worker@univ-annaba.dz", "K. Benaissa (Agent Maintenance)", "Service Technique Sidi Amar"),
    Role.FLIB: ("bib@univ-annaba.dz", "S. Boumediene (Dir. Bibliothèque)", "Bibliothèque Centrale Sidi Amar"),
    Role.FSPO: ("stade@univ-annaba.dz", "R. Ziani (Dir. Complexe Sportif)", "Activités Sportives Sidi Amar"),
    Role.FRES: ("resto@univ-annaba.dz", "N. Khelifi (Dir. Restaurant Univ.)", "Services Centraux"),
    Role.SUP: ("super@univ-annaba.dz", "Super Admin (Demo All-Access)", "UBMA Sidi Amar · Central"),
}

# Sliding brute-force rate limiter (5 failures -> 30s lock)
_LOCK = threading.Lock()
_FAIL_STATE: dict[str, tuple[int, float]] = {}  # key -> (count, lock_until_epoch)
MAX_FAILURES = 5
LOCK_SECONDS = 30


def reset_rate_limiter() -> None:
    with _LOCK:
        _FAIL_STATE.clear()


def check_lock_seconds(key: str) -> int:
    now = _time.time()
    with _LOCK:
        cnt, until = _FAIL_STATE.get(key, (0, 0.0))
        if until > now:
            return max(1, int(until - now))
        if until and until <= now:
            _FAIL_STATE.pop(key, None)
        return 0


def record_failure(key: str) -> int:
    now = _time.time()
    with _LOCK:
        cnt, until = _FAIL_STATE.get(key, (0, 0.0))
        if until and until <= now:
            cnt = 0
        cnt += 1
        if cnt >= MAX_FAILURES:
            lock_until = now + LOCK_SECONDS
            _FAIL_STATE[key] = (cnt, lock_until)
            return LOCK_SECONDS
        _FAIL_STATE[key] = (cnt, 0.0)
        return 0


def clear_failures(key: str) -> None:
    with _LOCK:
        _FAIL_STATE.pop(key, None)


def sha256_hex(val: str) -> str:
    return hashlib.sha256(val.strip().encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class Actor:
    role: Role
    login: str
    name: str
    department: str


def hash_password(pw: str) -> str:
    return _hasher.hash(pw)


def verify_password(hash_: str, pw: str) -> bool:
    if not hash_:
        return False
    try:
        return _hasher.verify(hash_, pw)
    except VerifyMismatchError:
        return False


def make_token(user: DemoUser) -> str:
    now = datetime.now(timezone.utc)
    return pyjwt.encode(
        {
            "sub": user.login,
            "role": user.role,
            "name": user.name,
            "dept": user.department,
            "scope": "access",
            "iat": now,
            "exp": now + timedelta(minutes=settings.jwt_ttl_min),
        },
        settings.jwt_secret,
        algorithm="HS256",
    )


def make_2fa_challenge_token(user: DemoUser) -> str:
    now = datetime.now(timezone.utc)
    return pyjwt.encode(
        {
            "sub": user.login,
            "role": user.role,
            "scope": "2fa_pending",
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        settings.jwt_secret,
        algorithm="HS256",
    )


def decode_token(token: str, required_scope: str = "access") -> dict:
    try:
        payload = pyjwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except pyjwt.PyJWTError:
        raise HTTPException(401, "Jeton invalide ou expiré")
    if payload.get("scope", "access") != required_scope:
        raise HTTPException(401, "Portée du jeton invalide")
    return payload


def _extract_actor(request: Request, required: bool) -> Actor | None:
    auth = request.headers.get("authorization") or ""
    if auth.lower().startswith("bearer "):
        payload = decode_token(auth[7:].strip(), required_scope="access")
        try:
            role = Role(payload["role"])
        except (KeyError, ValueError):
            raise HTTPException(401, "Jeton sans rôle valide")
        defaults = DEMO_ROLE_DEFAULTS[role]
        return Actor(
            role=role,
            login=payload.get("sub", defaults[0]),
            name=payload.get("name", defaults[1]),
            department=payload.get("dept", defaults[2]),
        )

    x_role = request.headers.get("x-role")
    if x_role:
        try:
            role = Role(x_role.strip().upper())
        except ValueError:
            raise HTTPException(400, f"Rôle inconnu : {x_role}")
        login, name, dept = DEMO_ROLE_DEFAULTS[role]
        return Actor(role=role, login=login, name=name, department=dept)

    if required:
        raise HTTPException(401, "Authentification requise")
    return None


def require_actor(request: Request) -> Actor:
    actor = _extract_actor(request, required=True)
    assert actor is not None
    return actor


def optional_actor(request: Request) -> Actor:
    actor = _extract_actor(request, required=False)
    if actor is not None:
        return actor
    login, name, dept = DEMO_ROLE_DEFAULTS[Role.A1]
    return Actor(role=Role.A1, login=login, name=name, department=dept)


def _log_auth_audit(db: Session, login_str: str, role_str: str, action: str, detail: str) -> None:
    db.add(
        AuditEntry(
            actor=login_str,
            actor_role=role_str,
            action=action,
            entity="auth",
            entity_id=login_str,
            detail=detail,
        )
    )


def authenticate_step1(db: Session, login_str: str, password: str) -> dict:
    clean_login = login_str.strip().lower()
    locked = check_lock_seconds(clean_login)
    if locked > 0:
        raise HTTPException(
            429,
            detail={
                "message": f"Trop de tentatives. Réessayez dans {locked}s.",
                "retry_after_seconds": locked,
            },
        )

    user = db.execute(select(DemoUser).where(DemoUser.login == clean_login)).scalar_one_or_none()
    if not user or not verify_password(user.password_hash, password):
        lock_sec = record_failure(clean_login)
        _log_auth_audit(db, clean_login or "unknown", user.role if user else "?", "auth.login_failed", "Mot de passe invalide")
        db.commit()
        if lock_sec > 0:
            raise HTTPException(
                429,
                detail={
                    "message": f"Compte temporairement verrouillé ({lock_sec}s) suite à 5 échecs.",
                    "retry_after_seconds": lock_sec,
                },
            )
        raise HTTPException(401, "Identifiants invalides")

    clear_failures(clean_login)

    if user.totp_enabled:
        _log_auth_audit(db, user.login, user.role, "auth.2fa_challenged", "Vérification TOTP / 2FA requise")
        db.commit()
        return {
            "status": "2fa_required",
            "challenge_token": make_2fa_challenge_token(user),
            "methods": ["totp", "recovery", "email_otp"],
            "role": user.role,
            "name": user.name,
            "login": user.login,
            "department": user.department,
        }

    _log_auth_audit(db, user.login, user.role, "auth.password_ok", "Connexion Argon2id + JWT")
    db.commit()
    return {
        "status": "authenticated",
        "token": make_token(user),
        "role": user.role,
        "name": user.name,
        "login": user.login,
        "department": user.department,
    }


def issue_email_otp(db: Session, challenge_token: str) -> dict:
    payload = decode_token(challenge_token, required_scope="2fa_pending")
    user = db.execute(select(DemoUser).where(DemoUser.login == payload["sub"])).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")

    code = f"{secrets.randbelow(1_000_000):06d}"
    user.email_otp_hash = sha256_hex(code)
    user.email_otp_expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)

    db.add(
        Notification(
            login=user.login,
            channel="email",
            subject="Code de vérification 2FA — R13 SUNSET",
            body=f"Votre code de vérification unique (valide 5 min) : {code}",
            link="/login",
        )
    )
    _log_auth_audit(db, user.login, user.role, "auth.email_otp_sent", "Code 6 chiffres émis vers Outbox Email")
    db.commit()
    return {"sent": True, "masked_email": user.login, "dev_outbox_hint": code}


def verify_2fa_code(db: Session, challenge_token: str, code: str) -> dict:
    payload = decode_token(challenge_token, required_scope="2fa_pending")
    clean_login = payload["sub"]

    locked = check_lock_seconds(f"2fa:{clean_login}")
    if locked > 0:
        raise HTTPException(
            429,
            detail={"message": f"Trop de codes erronés. Attendez {locked}s.", "retry_after_seconds": locked},
        )

    user = db.execute(select(DemoUser).where(DemoUser.login == clean_login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")

    clean_code = code.strip().upper()
    verified_via = ""

    # 1. RFC 6238 TOTP check
    if user.totp_secret and clean_code.isdigit() and len(clean_code) == 6:
        if pyotp.TOTP(user.totp_secret).verify(clean_code, valid_window=1):
            verified_via = "totp"

    # 2. Email OTP check
    if not verified_via and user.email_otp_hash and user.email_otp_expires_at:
        exp = user.email_otp_expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp > datetime.now(timezone.utc) and sha256_hex(clean_code) == user.email_otp_hash:
            user.email_otp_hash = ""
            user.email_otp_expires_at = None
            verified_via = "email_otp"

    # 3. Single-use Recovery Code check
    if not verified_via and user.recovery_codes_hashes:
        h = sha256_hex(clean_code)
        hashes = list(user.recovery_codes_hashes)
        if h in hashes:
            hashes.remove(h)
            user.recovery_codes_hashes = hashes
            verified_via = "recovery_code"

    if not verified_via:
        lock_sec = record_failure(f"2fa:{clean_login}")
        _log_auth_audit(db, user.login, user.role, "auth.2fa_failed", "Code 2FA invalide")
        db.commit()
        if lock_sec > 0:
            raise HTTPException(
                429,
                detail={"message": f"2FA bloquée ({lock_sec}s) suite à 5 échecs.", "retry_after_seconds": lock_sec},
            )
        raise HTTPException(401, "Code 2FA invalide ou expiré")

    clear_failures(f"2fa:{clean_login}")
    _log_auth_audit(db, user.login, user.role, "auth.2fa_ok", f"2FA validée via {verified_via}")
    db.commit()
    return {
        "status": "authenticated",
        "verified_via": verified_via,
        "token": make_token(user),
        "role": user.role,
        "name": user.name,
        "login": user.login,
        "department": user.department,
    }
