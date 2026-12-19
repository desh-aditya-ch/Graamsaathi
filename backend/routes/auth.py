"""Admin login: POST /api/auth/login, GET /api/auth/me, POST /api/auth/logout."""
import threading
import time

from flask import Blueprint, jsonify, request

from services import auth

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

_lock = threading.Lock()
_fails: dict = {}          # ip -> recent failed-login times
MAX_FAILS, WINDOW = 5, 600  # 5 wrong passwords per 10 minutes per IP


def _ip() -> str:
    return (request.headers.get("X-Forwarded-For") or request.remote_addr or "?").split(",")[0].strip()


@bp.post("/login")
def login():
    ip, now = _ip(), time.time()
    with _lock:
        recent = [t for t in _fails.get(ip, []) if now - t < WINDOW]
        _fails[ip] = recent
        if len(recent) >= MAX_FAILS:
            return jsonify({"error": "Too many wrong attempts. Please wait 10 minutes and try again."}), 429
    data = request.get_json(silent=True) or {}
    user = auth.check_login(str(data.get("email", "")), str(data.get("password", "")))
    if not user:
        with _lock:
            _fails.setdefault(ip, []).append(now)
        return jsonify({"error": "Wrong email or password."}), 401
    with _lock:
        _fails.pop(ip, None)
    resp = jsonify({"ok": True, "user": user})
    resp.set_cookie(auth.COOKIE, auth.make_token(user), max_age=auth.MAX_AGE, httponly=True,
                    samesite="Lax", secure=request.is_secure, path="/")
    return resp


@bp.get("/me")
def me():
    # Always 200: "not logged in" is a normal answer here (every page's navbar asks), not an error.
    return jsonify({"user": auth.current_admin()})


@bp.post("/logout")
def logout():
    resp = jsonify({"ok": True})
    resp.delete_cookie(auth.COOKIE, path="/")
    return resp
