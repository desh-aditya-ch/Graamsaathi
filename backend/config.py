import os
from dotenv import load_dotenv

# Secrets live in backend/.env (git-ignored). See .env.example.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

# ── API Keys ─────────────────────────────────────────────────────────────────
SARVAM_KEY    = os.getenv("SARVAM_KEY", "")
ANTHROPIC_KEY = os.getenv("ANTHROPIC_KEY", "")
GROQ_KEY      = os.getenv("GROQ_KEY", "")

# ── MongoDB ───────────────────────────────────────────────────────────────────
MONGO_URI = os.getenv("MONGO_URI", "")
DB_NAME   = os.getenv("DB_NAME", "munshi_box")

# ── MQTT ──────────────────────────────────────────────────────────────────────
MQTT_HOST = os.getenv("MQTT_HOST", "")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))
MQTT_USER = os.getenv("MQTT_USER", "")
MQTT_PASS = os.getenv("MQTT_PASS", "")

# ── Voice (Sarvam bulbul:v3) ─────────────────────────────────────────────────
# One young Indian woman's voice for every language, so Gramsaathi sounds like the same person.
# Other female voices: ritu, neha, pooja, simran, kavya, ishita, shreya, roopa, tanya, shruti, suhani, kavitha, rupali
TTS_VOICE = "ritu"
TTS_PACE  = 1.0          # 0.5-2.0; lower for elderly visitors

# ── Audio ─────────────────────────────────────────────────────────────────────
SAMPLE_RATE  = 16000
RECORD_SECS  = 4
SESSION_TTL  = 600

# ── Scheme DB ─────────────────────────────────────────────────────────────────
SCHEME_STALE_DAYS    = 90
REMINDER_DAYS        = 15
# Reminder call after a "yes" (services/reminders.py). 60 s for testing; 604800 = 7 days.
REMINDER_DELAY_SECONDS = int(os.getenv("REMINDER_DELAY_SECONDS", "60"))
PHONE_RETENTION_DAYS = 90

# ── Flask ─────────────────────────────────────────────────────────────────────
SECRET_KEY = os.getenv("SECRET_KEY", "")
DEBUG      = os.getenv("DEBUG", "true").lower() == "true"
PORT       = int(os.getenv("PORT", "5000"))

# ── WhatsApp (Twilio) — leave blank to use QR / wa.me link only ──────────────
TWILIO_SID   = os.getenv("TWILIO_SID", "")
TWILIO_TOKEN = os.getenv("TWILIO_TOKEN", "")
TWILIO_FROM  = os.getenv("TWILIO_FROM", "")   # Twilio sandbox number

# ── Returning-user key salt (hash of aadhaar_last4 + dob, never stored raw) ──
USER_KEY_SALT = os.getenv("USER_KEY_SALT", "")

# ── Phone agent: "Call me" button (routes/voice_agent.py). Same names as the Hackoverflow project. ──
# The agent's tools are a separate app: mcp_server/ (deploy it on its own server).
# Any of these three left empty here is taken from mcp_server/.env (when that app sits next to this one),
# so the ElevenLabs settings can be kept in one place.
from dotenv import dotenv_values
_mcp_env = dotenv_values(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "mcp_server", ".env"))


def _eleven(name: str, alt: str = "") -> str:
    return (os.getenv(name) or (os.getenv(alt) if alt else "") or _mcp_env.get(name) or "").strip()


ELEVENLABS_API_KEY    = _eleven("ELEVENLABS_API_KEY")
AGENT_ID              = _eleven("AGENT_ID", "ELEVENLABS_AGENT_ID")
AGENT_PHONE_NUMBER_ID = _eleven("AGENT_PHONE_NUMBER_ID", "ELEVENLABS_PHONE_NUMBER_ID")
# If set, "Call me" always rings this number instead of asking for one (demo / Twilio trial: verified number).
CALL_TO_NUMBER        = os.getenv("CALL_TO_NUMBER", "")

# Panchayat admin login. Only staff log in; villagers use the kiosk and phone without any account.
ADMIN_EMAIL    = os.getenv("ADMIN_EMAIL", "").strip().lower()
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
