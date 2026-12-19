import certifi
from pymongo import MongoClient
from config import MONGO_URI, DB_NAME

_client = MongoClient(MONGO_URI, tlsCAFile=certifi.where()) if MONGO_URI.startswith("mongodb+srv") else MongoClient(MONGO_URI)
db = _client[DB_NAME]

schemes    = db["schemes"]
grievances = db["grievances"]
call_refs  = db["call_refs"]        # written by the backend when it places a call
reminders  = db["call_reminders"]   # read by the backend's reminder scheduler
