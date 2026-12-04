import pyotp

from app.core.auth import reset_rate_limiter


def test_discover_identity_and_totp_flag(client):
    r1 = client.get("/api/v1/auth/discover", params={"login": "benali@univ-annaba.dz"})
    assert r1.status_code == 200
    assert r1.json()["found"] is True
    assert r1.json()["role"] == "A3"
    assert r1.json()["totp_enabled"] is False

    r2 = client.get("/api/v1/auth/discover", params={"login": "rectorat@univ-annaba.dz"})
    assert r2.status_code == 200
    assert r2.json()["totp_enabled"] is True

    r3 = client.get("/api/v1/auth/discover", params={"login": "nobody@univ-annaba.dz"})
    assert r3.status_code == 200
    assert r3.json()["found"] is False


def test_n3_step_up_2fa_totp_and_recovery_and_email_otp(client):
    reset_rate_limiter()
    # Step 1: password -> 2fa_required
    r1 = client.post(
        "/api/v1/auth/login",
        json={"login": "rectorat@univ-annaba.dz", "password": "sunset-demo"},
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["status"] == "2fa_required"
    ctok = b1["challenge_token"]

    # Step 2a: verify via real TOTP code
    code = pyotp.TOTP("SUNSETRUBMAADMIN").now()
    r2 = client.post("/api/v1/auth/2fa/verify", json={"challenge_token": ctok, "code": code})
    assert r2.status_code == 200
    assert r2.json()["status"] == "authenticated"
    assert r2.json()["verified_via"] == "totp"
    assert r2.json()["token"]

    # Step 2b: verify via single-use Recovery Code (works once, rejected second time)
    r3 = client.post("/api/v1/auth/2fa/verify", json={"challenge_token": ctok, "code": "SUNSET-R13-0001"})
    assert r3.status_code == 200
    assert r3.json()["verified_via"] == "recovery_code"

    r3_replay = client.post("/api/v1/auth/2fa/verify", json={"challenge_token": ctok, "code": "SUNSET-R13-0001"})
    assert r3_replay.status_code == 401

    # Step 2c: verify via Email OTP fallback
    otp_req = client.post("/api/v1/auth/2fa/email-otp", json={"challenge_token": ctok})
    assert otp_req.status_code == 200
    hint = otp_req.json()["dev_outbox_hint"]
    r4 = client.post("/api/v1/auth/2fa/verify", json={"challenge_token": ctok, "code": hint})
    assert r4.status_code == 200
    assert r4.json()["verified_via"] == "email_otp"


def test_bruteforce_429_rate_limiter(client):
    reset_rate_limiter()
    for _ in range(4):
        bad = client.post("/api/v1/auth/login", json={"login": "etudiant@univ-annaba.dz", "password": "wrong"})
        assert bad.status_code == 401
    fifth = client.post("/api/v1/auth/login", json={"login": "etudiant@univ-annaba.dz", "password": "wrong"})
    assert fifth.status_code == 429
    assert fifth.json()["detail"]["retry_after_seconds"] > 0
    reset_rate_limiter()


def test_2fa_enrollment_lifecycle_for_a2(client):
    reset_rate_limiter()
    login_res = client.post(
        "/api/v1/auth/login",
        json={"login": "mansouri@univ-annaba.dz", "password": "sunset-demo"},
    ).json()
    tok = login_res["token"]

    setup = client.post("/api/v1/auth/2fa/setup", headers={"Authorization": f"Bearer {tok}"}).json()
    secret = setup["secret"]
    assert "otpauth://totp/" in setup["otpauth_uri"]

    valid_code = pyotp.TOTP(secret).now()
    conf = client.post(
        "/api/v1/auth/2fa/confirm",
        json={"secret": secret, "code": valid_code},
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert conf.status_code == 200
    assert len(conf.json()["recovery_codes"]) == 8

    # Disable again so other tests stay unaffected
    dis = client.post("/api/v1/auth/2fa/disable", headers={"Authorization": f"Bearer {tok}"})
    assert dis.status_code == 200
    assert dis.json()["totp_enabled"] is False


def test_webauthn_begin_options_generated(client):
    login_res = client.post(
        "/api/v1/auth/login",
        json={"login": "benali@univ-annaba.dz", "password": "sunset-demo"},
    ).json()
    tok = login_res["token"]

    reg_begin = client.post(
        "/api/v1/auth/webauthn/register/begin",
        headers={"Authorization": f"Bearer {tok}"},
    )
    assert reg_begin.status_code == 200
    assert reg_begin.json()["options"]["rp"]["id"] == "localhost"


def test_qr_handoff_state_machine_and_replay_protection(client):
    init = client.post("/api/v1/auth/qr/init")
    assert init.status_code == 200
    sid = init.json()["session_id"]

    scan = client.post(f"/api/v1/auth/qr/{sid}/scan")
    assert scan.status_code == 200
    assert scan.json()["status"] == "scanned"

    app_ok = client.post(
        f"/api/v1/auth/qr/{sid}/approve",
        json={"login": "benali@univ-annaba.dz", "password": "sunset-demo"},
    )
    assert app_ok.status_code == 200
    assert app_ok.json()["approved"] is True

    # Replay must fail with 409
    replay = client.post(
        f"/api/v1/auth/qr/{sid}/approve",
        json={"login": "benali@univ-annaba.dz", "password": "sunset-demo"},
    )
    assert replay.status_code == 409
