import certifi
from pymongo import MongoClient
from config import MONGO_URI, DB_NAME

# Atlas (mongodb+srv) needs TLS with certifi's CA list; a local mongod does not.
_client = MongoClient(MONGO_URI, tlsCAFile=certifi.where()) if MONGO_URI.startswith("mongodb+srv") else MongoClient(MONGO_URI)
db      = _client[DB_NAME]

# Collections
sessions   = db["sessions"]
schemes    = db["schemes"]
analytics  = db["analytics"]
followups  = db["followups"]
grievances = db["grievances"]
admins     = db["admins"]      # panchayat staff logins (role-based access)

# Returning families look up their earlier visit by the code on their slip.
sessions.create_index("slip.family_code", sparse=True)
