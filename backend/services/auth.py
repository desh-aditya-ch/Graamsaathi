"""Role-based access for panchayat staff.

Only admins have accounts. Villagers never log in: the kiosk, /track and the phone agent stay open.
Login sets an HttpOnly cookie holding a signed token (itsdangerous, SECRET_KEY), valid for 12 hours.
"""
from datetime import datetime
from functools import wraps

from flask import jsonify, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

import config
from models import admins

COOKIE = "gs_admin"
MAX_AGE = 12 * 3600                  # seconds a login lasts
ROLES = ("panchayat_admin",)         # add more roles here (e.g. "block_officer") and pass them to require_role

_signer = URLSafeTimedSerializer(config.SECRET_KEY or "dev-only-change-me", salt="gramsaathi-admin")


def ensure_admin(email: str, password: str, role: str = "panchayat_admin", reset: bool = False) -> str:
    """Create the admin if missing (or reset the password when reset=True). Stores only a hash."""
    email = email.strip().lower()
    if admins.find_one({"email": email}) and not reset:
        return "exists"
    admins.update_one({"email": email}, {"$set": {
        "email": email, "role": role, "active": True,
        "password_hash": generate_password_hash(password),
        "updated_at": datetime.utcnow()},
        "$setOnInsert": {"created_at": datetime.utcnow()}}, upsert=True)
    admins.create_index("email", unique=True)
    return "reset" if reset else "created"


def check_login(email: str, password: str) -> dict | None:
    a = admins.find_one({"email": (email or "").strip().lower(), "active": True})
    if a and check_password_hash(a["password_hash"], password or ""):
        admins.update_one({"_id": a["_id"]}, {"$set": {"last_login_at": datetime.utcnow()}})
        return {"email": a["email"], "role": a["role"]}
    return None


def make_token(user: dict) -> str:
    return _signer.dumps({"email": user["email"], "role": user["role"]})


def current_admin() -> dict | None:
    tok = request.cookies.get(COOKIE)
    if not tok:
        return None
    try:
        data = _signer.loads(tok, max_age=MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None
    # Re-check the database so a removed or deactivated admin loses access at once.
    a = admins.find_one({"email": data.get("email"), "active": True}, {"email": 1, "role": 1})
    return {"email": a["email"], "role": a["role"]} if a else None


def require_role(*roles: str):
    """Decorator: 401 if not logged in, 403 if logged in with a role that isn't allowed."""
    allowed = roles or ROLES

    def deco(fn):
        @wraps(fn)
        def inner(*a, **kw):
            user = current_admin()
            if not user:
                return jsonify({"error": "Please log in as a panchayat admin."}), 401
            if user["role"] not in allowed:
                return jsonify({"error": "Your account can't open this."}), 403
            return fn(*a, **kw)
        return inner
    return deco
