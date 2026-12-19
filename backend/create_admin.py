"""Create (or reset) the panchayat admin from ADMIN_EMAIL / ADMIN_PASSWORD in .env.

    python create_admin.py           create if missing
    python create_admin.py --reset   also reset the password to the one in .env

The backend also creates this admin by itself at startup if it doesn't exist yet.
"""
import sys

import config
from services.auth import ensure_admin

if not (config.ADMIN_EMAIL and config.ADMIN_PASSWORD):
    sys.exit("Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.")
print(config.ADMIN_EMAIL, "->", ensure_admin(config.ADMIN_EMAIL, config.ADMIN_PASSWORD, reset="--reset" in sys.argv))
