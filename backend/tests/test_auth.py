import pytest
from fastapi.testclient import TestClient

from app.auth import hash_password, verify_password
from app.main import app


@pytest.fixture()
def anon():
    with TestClient(app) as c:
        yield c


def test_password_hash_roundtrip_and_salting():
    a, b = hash_password("correct horse"), hash_password("correct horse")
    assert a != b and verify_password("correct horse", a) and not verify_password("wrong", a)
    assert not verify_password("x", "garbage")


def test_protected_routes_need_login(anon):
    assert anon.get("/api/auth/me").status_code == 401
    assert anon.get("/api/simulations").status_code == 401
    assert anon.post("/api/simulations", json={}).status_code == 401
    assert anon.get("/api/health").status_code == 200 and anon.get("/api/meta").status_code == 200


def test_register_login_logout_flow(anon):
    r = anon.post("/api/auth/register", json={"email": "Ada@Example.com", "password": "longenough1", "name": "Ada"})
    assert r.status_code == 201 and r.json()["user"]["email"] == "ada@example.com"
    set_cookie = r.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie
    assert anon.get("/api/auth/me").json()["user"]["name"] == "Ada"
    assert anon.get("/api/simulations").status_code == 200
    assert anon.post("/api/auth/logout").status_code == 204
    assert anon.get("/api/auth/me").status_code == 401
    ok = anon.post("/api/auth/login", json={"email": "ada@example.com", "password": "longenough1"})
    assert ok.status_code == 200 and anon.get("/api/auth/me").status_code == 200


@pytest.mark.parametrize("payload,code", [
    ({"email": "nope", "password": "longenough1", "name": "A"}, 422),
    ({"email": "b@example.com", "password": "short", "name": "B"}, 422),
    ({"email": "c@example.com", "password": "longenough1", "name": ""}, 422),
])
def test_register_validation(anon, payload, code):
    assert anon.post("/api/auth/register", json=payload).status_code == code


def test_duplicate_email_and_bad_login_and_throttle(anon):
    body = {"email": "dup@example.com", "password": "longenough1", "name": "Dup"}
    assert anon.post("/api/auth/register", json=body).status_code == 201
    assert anon.post("/api/auth/register", json=body).status_code == 409
    anon.cookies.clear()
    bad = {"email": "dup@example.com", "password": "wrongwrong"}
    codes = [anon.post("/api/auth/login", json=bad).status_code for _ in range(6)]
    assert codes[:5] == [401] * 5 and codes[5] == 429
    # even the right password is refused while throttled
    assert anon.post("/api/auth/login", json={"email": "dup@example.com", "password": "longenough1"}).status_code == 429
