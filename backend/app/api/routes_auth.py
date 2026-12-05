"""Advanced Authentication API:
- Identity Discovery (adaptive posture)
- Argon2id Login + 429 Brute-Force Shield + Step-up 2FA
- RFC 6238 TOTP 2FA (pyotp) + Recovery Codes + Email OTP Fallback
- FIDO2 / WebAuthn Hardware Passkeys (py_webauthn)
- Cross-Device QR Session Handoff over SSE
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import secrets

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import pyotp
from sqlalchemy import select
from sqlalchemy.orm import Session
import webauthn
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.core.auth import (
    Actor,
    _log_auth_audit,
    authenticate_step1,
    check_lock_seconds,
    issue_email_otp,
    make_token,
    require_actor,
    sha256_hex,
    verify_2fa_code,
    verify_password,
)
from app.db.session import SessionLocal, get_db
from app.models import AuthChallenge, DemoUser, QrAuthSession, WebAuthnCredential
from app.schemas.booking import LoginIn

router = APIRouter(prefix="/auth", tags=["auth-advanced"])

RP_ID = "localhost"
RP_NAME = "R13 SUNSET · UBMA"
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
]

# In-memory QR SSE channel map: session_id -> set[asyncio.Queue]
_QR_SUBS: dict[str, set[asyncio.Queue]] = {}


def _publish_qr(session_id: str, payload: dict) -> None:
    for q in list(_QR_SUBS.get(session_id, set())):
        try:
            q.put_nowait(payload)
        except asyncio.QueueFull:
            pass


class TwoFactorVerifyIn(BaseModel):
    challenge_token: str
    code: str


class TwoFactorEmailIn(BaseModel):
    challenge_token: str


class TwoFactorConfirmIn(BaseModel):
    secret: str
    code: str


class WebAuthnFinishIn(BaseModel):
    challenge_id: str
    credential: dict
    device_name: str = "MacBook Touch ID / Passkey"


class WebAuthnLoginBeginIn(BaseModel):
    login: str = ""


class QrApproveIn(BaseModel):
    login: str
    password: str = "sunset-demo"


@router.get("/demo-users")
def list_demo_users(db: Session = Depends(get_db)):
    users = db.execute(select(DemoUser).order_by(DemoUser.id)).scalars().all()
    return [
        {
            "role": u.role,
            "name": u.name,
            "login": u.login,
            "department": u.department,
            "title": u.title,
            "powers": u.powers,
            "totp_enabled": u.totp_enabled,
        }
        for u in users
    ]


@router.get("/discover")
def discover_identity(login: str, db: Session = Depends(get_db)):
    """Adaptive posture lookup before password/passkey prompt."""
    clean = login.strip().lower()
    user = db.execute(select(DemoUser).where(DemoUser.login == clean)).scalar_one_or_none()
    if not user:
        return {"found": False}
    passkeys_count = len(
        list(db.execute(select(WebAuthnCredential).where(WebAuthnCredential.user_login == clean)).scalars())
    )
    return {
        "found": True,
        "login": user.login,
        "name": user.name,
        "role": user.role,
        "department": user.department,
        "has_passkey": passkeys_count > 0,
        "passkeys_count": passkeys_count,
        "totp_enabled": user.totp_enabled,
        "locked_seconds": check_lock_seconds(clean),
    }


@router.get("/me")
def get_me(db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    user = db.execute(select(DemoUser).where(DemoUser.login == actor.login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Profil introuvable")
    creds = list(db.execute(select(WebAuthnCredential).where(WebAuthnCredential.user_login == user.login)).scalars())
    return {
        "login": user.login,
        "name": user.name,
        "role": user.role,
        "department": user.department,
        "powers": user.powers,
        "matricule": user.matricule,
        "title": user.title,
        "phone": user.phone,
        "office": user.office,
        "bio": user.bio,
        "specialty_modules": user.specialty_modules or [],
        "totp_enabled": user.totp_enabled,
        "recovery_codes_remaining": len(user.recovery_codes_hashes or []),
        "passkeys": [
            {
                "id": c.id,
                "credential_id": c.credential_id,
                "device_name": c.device_name,
                "sign_count": c.sign_count,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in creds
        ],
    }


@router.post("/login")
def auth_login(payload: LoginIn, db: Session = Depends(get_db)):
    return authenticate_step1(db, payload.login, payload.password)


@router.post("/2fa/email-otp")
def send_2fa_email_otp(payload: TwoFactorEmailIn, db: Session = Depends(get_db)):
    return issue_email_otp(db, payload.challenge_token)


@router.post("/2fa/verify")
def verify_2fa(payload: TwoFactorVerifyIn, db: Session = Depends(get_db)):
    return verify_2fa_code(db, payload.challenge_token, payload.code)


@router.post("/2fa/setup")
def setup_2fa(db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    user = db.execute(select(DemoUser).where(DemoUser.login == actor.login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")
    secret = pyotp.random_base32()
    uri = pyotp.totp.TOTP(secret).provisioning_uri(name=user.login, issuer_name="R13 SUNSET · UBMA")
    return {"secret": secret, "otpauth_uri": uri}


@router.post("/2fa/confirm")
def confirm_2fa(payload: TwoFactorConfirmIn, db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    user = db.execute(select(DemoUser).where(DemoUser.login == actor.login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")
    if not pyotp.TOTP(payload.secret).verify(payload.code.strip(), valid_window=1):
        raise HTTPException(400, "Code TOTP incorrect — vérifiez l heure de votre téléphone")

    plain_recovery = [f"SUNSET-{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}" for _ in range(8)]
    user.totp_secret = payload.secret
    user.totp_enabled = True
    user.recovery_codes_hashes = [sha256_hex(c) for c in plain_recovery]
    _log_auth_audit(db, user.login, user.role, "auth.2fa_enabled", "2FA TOTP activée avec 8 codes de secours")
    db.commit()
    return {"totp_enabled": True, "recovery_codes": plain_recovery}


@router.post("/2fa/disable")
def disable_2fa(db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    user = db.execute(select(DemoUser).where(DemoUser.login == actor.login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")
    user.totp_enabled = False
    user.totp_secret = ""
    user.recovery_codes_hashes = []
    _log_auth_audit(db, user.login, user.role, "auth.2fa_disabled", "2FA désactivée par l utilisateur")
    db.commit()
    return {"totp_enabled": False}


# ---------------- FIDO2 / WebAuthn Passkeys ----------------

@router.post("/webauthn/register/begin")
def webauthn_register_begin(db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    user = db.execute(select(DemoUser).where(DemoUser.login == actor.login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")
    existing = list(db.execute(select(WebAuthnCredential).where(WebAuthnCredential.user_login == user.login)).scalars())

    options = webauthn.generate_registration_options(
        rp_id=RP_ID,
        rp_name=RP_NAME,
        user_id=user.login.encode("utf-8"),
        user_name=user.login,
        user_display_name=user.name,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
        exclude_credentials=[
            PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id)) for c in existing
        ],
    )
    cid = secrets.token_urlsafe(24)
    challenge_b64 = bytes_to_base64url(options.challenge)
    db.add(
        AuthChallenge(
            challenge_id=cid,
            kind="webauthn_reg",
            user_login=user.login,
            challenge_b64=challenge_b64,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
    )
    db.commit()
    return {"challenge_id": cid, "options": json.loads(webauthn.options_to_json(options))}


@router.post("/webauthn/register/complete")
def webauthn_register_complete(
    payload: WebAuthnFinishIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    ch = db.get(AuthChallenge, payload.challenge_id)
    if not ch or ch.consumed or ch.kind != "webauthn_reg" or ch.user_login != actor.login:
        raise HTTPException(400, "Challenge WebAuthn invalide")
    exp = ch.expires_at if ch.expires_at.tzinfo else ch.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(400, "Challenge expiré")

    try:
        verified = webauthn.verify_registration_response(
            credential=payload.credential,
            expected_challenge=base64url_to_bytes(ch.challenge_b64),
            expected_rp_id=RP_ID,
            expected_origin=ALLOWED_ORIGINS,
            require_user_verification=False,
        )
    except Exception as exc:
        raise HTTPException(400, f"Échec vérification FIDO2 : {exc}")

    ch.consumed = True
    cred_id_b64 = bytes_to_base64url(verified.credential_id)
    pub_b64 = bytes_to_base64url(verified.credential_public_key)
    rec = WebAuthnCredential(
        user_login=actor.login,
        credential_id=cred_id_b64,
        public_key=pub_b64,
        sign_count=verified.sign_count,
        aaguid=str(verified.aaguid or ""),
        device_name=payload.device_name[:120],
    )
    db.add(rec)
    _log_auth_audit(db, actor.login, actor.role.value, "auth.passkey_registered", f"Passkey ajoutée ({rec.device_name})")
    db.commit()
    db.refresh(rec)
    return {"registered": True, "id": rec.id, "device_name": rec.device_name}


@router.delete("/webauthn/{cred_id}")
def delete_passkey(cred_id: int, db: Session = Depends(get_db), actor: Actor = Depends(require_actor)):
    rec = db.get(WebAuthnCredential, cred_id)
    if not rec or rec.user_login != actor.login:
        raise HTTPException(404, "Passkey introuvable")
    db.delete(rec)
    _log_auth_audit(db, actor.login, actor.role.value, "auth.passkey_removed", rec.device_name)
    db.commit()
    return {"deleted": True}


@router.post("/webauthn/login/begin")
def webauthn_login_begin(payload: WebAuthnLoginBeginIn, db: Session = Depends(get_db)):
    clean = payload.login.strip().lower()
    allow = None
    if clean:
        creds = list(db.execute(select(WebAuthnCredential).where(WebAuthnCredential.user_login == clean)).scalars())
        if not creds:
            raise HTTPException(404, "Aucune Passkey enregistrée sur ce compte")
        allow = [PublicKeyCredentialDescriptor(id=base64url_to_bytes(c.credential_id)) for c in creds]

    options = webauthn.generate_authentication_options(
        rp_id=RP_ID,
        allow_credentials=allow,
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    cid = secrets.token_urlsafe(24)
    challenge_b64 = bytes_to_base64url(options.challenge)
    db.add(
        AuthChallenge(
            challenge_id=cid,
            kind="webauthn_auth",
            user_login=clean,
            challenge_b64=challenge_b64,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=5),
        )
    )
    db.commit()
    return {
        "challenge_id": cid,
        "challenge_preview": challenge_b64[:22] + "...",
        "options": json.loads(webauthn.options_to_json(options)),
    }


@router.post("/webauthn/login/complete")
def webauthn_login_complete(payload: WebAuthnFinishIn, db: Session = Depends(get_db)):
    ch = db.get(AuthChallenge, payload.challenge_id)
    if not ch or ch.consumed or ch.kind != "webauthn_auth":
        raise HTTPException(400, "Challenge Passkey invalide")
    exp = ch.expires_at if ch.expires_at.tzinfo else ch.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(400, "Challenge expiré")

    raw_id = payload.credential.get("id") or payload.credential.get("rawId") or ""
    cred = db.execute(select(WebAuthnCredential).where(WebAuthnCredential.credential_id == raw_id)).scalar_one_or_none()
    if not cred:
        raise HTTPException(401, "Passkey non reconnue sur le serveur")

    try:
        verified = webauthn.verify_authentication_response(
            credential=payload.credential,
            expected_challenge=base64url_to_bytes(ch.challenge_b64),
            expected_rp_id=RP_ID,
            expected_origin=ALLOWED_ORIGINS,
            credential_public_key=base64url_to_bytes(cred.public_key),
            credential_current_sign_count=cred.sign_count,
            require_user_verification=False,
        )
    except Exception as exc:
        raise HTTPException(401, f"Signature Passkey invalide : {exc}")

    ch.consumed = True
    cred.sign_count = verified.new_sign_count
    user = db.execute(select(DemoUser).where(DemoUser.login == cred.user_login)).scalar_one_or_none()
    if not user:
        raise HTTPException(404, "Compte associé introuvable")

    _log_auth_audit(
        db, user.login, user.role, "auth.passkey_ok",
        f"Signature FIDO2 vérifiée (sign_count={cred.sign_count}, device={cred.device_name})",
    )
    db.commit()
    return {
        "status": "authenticated",
        "token": make_token(user),
        "role": user.role,
        "name": user.name,
        "login": user.login,
        "department": user.department,
        "sign_count": cred.sign_count,
    }


# ---------------- Cross-Device QR SSE Auth Bridge ----------------

@router.post("/qr/init")
def qr_auth_init(db: Session = Depends(get_db)):
    sid = secrets.token_urlsafe(18)
    exp = datetime.now(timezone.utc) + timedelta(seconds=120)
    db.add(QrAuthSession(session_id=sid, status="pending", expires_at=exp))
    db.commit()
    return {"session_id": sid, "expires_at": exp.isoformat(), "ttl_seconds": 120}


@router.get("/qr/{session_id}/status")
def qr_auth_status(session_id: str, db: Session = Depends(get_db)):
    qr = db.get(QrAuthSession, session_id)
    if not qr:
        raise HTTPException(404, "Session QR introuvable")
    exp = qr.expires_at if qr.expires_at.tzinfo else qr.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc) and qr.status in ("pending", "scanned"):
        return {"session_id": session_id, "status": "expired"}
    return {"session_id": session_id, "status": qr.status, "expires_at": exp.isoformat()}


@router.post("/qr/{session_id}/scan")
def qr_auth_scan(session_id: str, db: Session = Depends(get_db)):
    qr = db.get(QrAuthSession, session_id)
    if not qr:
        raise HTTPException(404, "Session QR introuvable")
    exp = qr.expires_at if qr.expires_at.tzinfo else qr.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(410, "Session QR expirée")
    if qr.status == "pending":
        qr.status = "scanned"
        db.commit()
        _publish_qr(session_id, {"status": "scanned"})
    return {"status": qr.status}


@router.post("/qr/{session_id}/approve")
def qr_auth_approve(session_id: str, payload: QrApproveIn, db: Session = Depends(get_db)):
    qr = db.get(QrAuthSession, session_id)
    if not qr:
        raise HTTPException(404, "Session QR introuvable")
    exp = qr.expires_at if qr.expires_at.tzinfo else qr.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(410, "Session QR expirée")
    if qr.status in ("approved", "consumed"):
        raise HTTPException(409, "Session QR déjà utilisée")

    clean = payload.login.strip().lower()
    user = db.execute(select(DemoUser).where(DemoUser.login == clean)).scalar_one_or_none()
    if not user or not verify_password(user.password_hash, payload.password):
        raise HTTPException(401, "Identifiants invalides pour validation mobile")

    token = make_token(user)
    qr.status = "approved"
    qr.approved_login = user.login
    qr.jwt_token = token
    _log_auth_audit(db, user.login, user.role, "auth.qr_handoff", f"Session QR {session_id[:8]} approuvée depuis mobile")
    db.commit()

    _publish_qr(
        session_id,
        {
            "status": "approved",
            "token": token,
            "role": user.role,
            "name": user.name,
            "login": user.login,
            "department": user.department,
        },
    )
    return {"approved": True, "login": user.login, "role": user.role}


@router.get("/qr/{session_id}/stream")
async def qr_auth_stream(session_id: str):
    q: asyncio.Queue = asyncio.Queue(maxsize=16)
    _QR_SUBS.setdefault(session_id, set()).add(q)

    async def gen():
        try:
            yield f"data: {json.dumps({'status': 'pending'})}\n\n"
            while True:
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=2.0)
                    yield f"data: {json.dumps(ev)}\n\n"
                    if ev.get("status") in ("approved", "expired"):
                        break
                except asyncio.TimeoutError:
                    with SessionLocal() as s:
                        qr = s.get(QrAuthSession, session_id)
                        if not qr:
                            yield f"data: {json.dumps({'status': 'expired'})}\n\n"
                            break
                        exp = qr.expires_at if qr.expires_at.tzinfo else qr.expires_at.replace(tzinfo=timezone.utc)
                        if exp < datetime.now(timezone.utc) and qr.status != "approved":
                            yield f"data: {json.dumps({'status': 'expired'})}\n\n"
                            break
                        if qr.status == "approved":
                            u = s.execute(select(DemoUser).where(DemoUser.login == qr.approved_login)).scalar_one()
                            yield f"data: {json.dumps({'status': 'approved', 'token': qr.jwt_token, 'role': u.role, 'name': u.name, 'login': u.login, 'department': u.department})}\n\n"
                            break
        finally:
            _QR_SUBS.get(session_id, set()).discard(q)

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
