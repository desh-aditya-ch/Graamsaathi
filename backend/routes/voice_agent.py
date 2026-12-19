"""Gramsaathi phone agent: "Call me" (ElevenLabs Conversational AI + Twilio).

  POST /api/call/me      Asks ElevenLabs to phone a visitor from the Twilio number connected in ElevenLabs.
  GET  /api/call/config  Tells the web app whether calling is set up, and the public agent id for web chat.

The agent's tools (schemes, documents, complaints) are served by the separate MCP app in mcp_server/.
Settings (backend/.env): ELEVENLABS_API_KEY, AGENT_ID, AGENT_PHONE_NUMBER_ID.
"""
import re, secrets, threading, time
from datetime import datetime

import requests
from flask import Blueprint, jsonify, request

import config
from models import db

call_refs = db["call_refs"]    # call_ref -> phone, so the agent never handles numbers

bp = Blueprint("voice_agent", __name__)

LANGS = {"en-IN": "English", "hi-IN": "Hindi", "te-IN": "Telugu", "ta-IN": "Tamil", "kn-IN": "Kannada", "mr-IN": "Marathi"}
# ElevenLabs language codes. The call is switched to the chosen language with a conversation override, so
# speech recognition, the voice and the reply language all start in it. Each one must be the agent's default
# language or one of its additional languages in ElevenLabs.
EL_LANG = {"en-IN": "en", "hi-IN": "hi", "te-IN": "te", "ta-IN": "ta", "kn-IN": "kn", "mr-IN": "mr"}

# The agent's first message is "{{greeting}}": the call opens in the language the visitor picked.
GREETINGS = {
    "en-IN": "Namaste{name}! I'm Gramsaathi. I can tell you which government schemes your family can get, or check on your complaint. How can I help?",
    "hi-IN": "नमस्ते{name}! मैं ग्रामसाथी हूँ। मैं बता सकती हूँ कि आपके परिवार को कौन-सी सरकारी योजनाएँ मिल सकती हैं, या आपकी शिकायत कहाँ तक पहुँची। बताइए, क्या मदद करूँ?",
    "te-IN": "నమస్తే{name}! నేను గ్రామసాథి. మీ కుటుంబానికి ఏ ప్రభుత్వ పథకాలు వస్తాయో చెప్తాను, లేదా మీ ఫిర్యాదు ఎక్కడ ఉందో చూస్తాను. చెప్పండి, ఏం సహాయం కావాలి?",
    "ta-IN": "வணக்கம்{name}! நான் கிராமசாத்தி. உங்கள் குடும்பத்துக்கு எந்த அரசு திட்டங்கள் கிடைக்கும் என்று சொல்வேன், அல்லது உங்கள் புகாரின் நிலையைப் பார்ப்பேன். என்ன உதவி வேண்டும்?",
    "kn-IN": "ನಮಸ್ಕಾರ{name}! ನಾನು ಗ್ರಾಮಸಾಥಿ. ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ಯಾವ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು ಸಿಗುತ್ತವೆ ಎಂದು ಹೇಳುತ್ತೇನೆ, ಅಥವಾ ನಿಮ್ಮ ದೂರಿನ ಸ್ಥಿತಿ ನೋಡುತ್ತೇನೆ. ಏನು ಸಹಾಯ ಬೇಕು?",
    "mr-IN": "नमस्कार{name}! मी ग्रामसाथी. तुमच्या कुटुंबाला कोणत्या सरकारी योजना मिळू शकतात ते सांगते, किंवा तुमची तक्रार कुठपर्यंत पोहोचली ते पाहते. सांगा, काय मदत करू?",
}

# ── Outbound call: "Gramsaathi will call you" ────────────────────────────────

_calls_lock = threading.Lock()
_last_call: dict = {}          # phone -> time of last call
_recent: list = []             # times of all recent calls
PER_PHONE_GAP = 120            # seconds between calls to the same phone
MAX_PER_HOUR = 30              # protects the Twilio bill


def _phone(raw: str) -> str | None:
    d = re.sub(r"[\s\-()]", "", str(raw or ""))
    if re.fullmatch(r"[6-9]\d{9}", d):
        return "+91" + d
    if re.fullmatch(r"0[6-9]\d{9}", d):
        return "+91" + d[1:]
    if re.fullmatch(r"\+?91[6-9]\d{9}", d):
        return "+" + d.lstrip("+")
    return None


def _calling_ready() -> bool:
    return bool(config.ELEVENLABS_API_KEY and config.AGENT_ID and config.AGENT_PHONE_NUMBER_ID)


def _demo_phone() -> str | None:
    """CALL_TO_NUMBER in .env: every "Call me" rings this one number (like the Hackoverflow tutor demo).
    Needed on a Twilio trial account, which can only call verified numbers."""
    return _phone(config.CALL_TO_NUMBER) if config.CALL_TO_NUMBER else None


@bp.get("/api/call/config")
def call_config():
    demo = _demo_phone()
    return jsonify({"calling": _calling_ready(), "agent_id": config.AGENT_ID or None,
                    "fixed_number": ("XXXXXX" + demo[-4:]) if demo else None})


@bp.post("/api/call/me")
def call_me():
    if not _calling_ready():
        return jsonify({"error": "Phone calls are not set up yet."}), 503
    data = request.get_json(silent=True) or {}
    phone = _demo_phone() or _phone(data.get("phone"))
    if not phone:
        return jsonify({"error": "Enter a 10-digit Indian mobile number."}), 400
    lang = data.get("language") if data.get("language") in LANGS else "en-IN"
    given = re.sub(r"[^\w .'-]", "", str(data.get("name") or ""))[:40].strip()
    name = given or "friend"
    greeting = GREETINGS[lang].format(name=f" {given}" if given else "")

    now = time.time()
    with _calls_lock:
        _recent[:] = [t for t in _recent if now - t < 3600]
        if now - _last_call.get(phone, 0) < PER_PHONE_GAP:
            return jsonify({"error": "A call to this number was just started. Please wait two minutes."}), 429
        if len(_recent) >= MAX_PER_HOUR:
            return jsonify({"error": "Too many calls right now. Please try again later."}), 429
        _last_call[phone] = now
        _recent.append(now)

    ok, result = place_call(phone, lang, name, greeting, call_type="new")
    if not ok:
        return jsonify({"error": "Could not start the call. Please try again."}), 502
    return jsonify({"ok": True, "conversation_id": result})


def new_call_ref(phone: str, lang: str, name: str) -> str:
    """A short id the agent passes back to book a reminder (MCP tool schedule_reminder). The agent never sees
    the phone number: the reminder looks it up here."""
    ref = secrets.token_urlsafe(6)
    call_refs.insert_one({"ref": ref, "phone": phone, "language": lang, "name": name, "created_at": datetime.utcnow()})
    return ref


def place_call(phone: str, lang: str, name: str, greeting: str, call_type: str = "new",
               reminder_schemes: str = "none") -> tuple[bool, str]:
    """Ring `phone` with the Gramsaathi agent, speaking `lang` from the first word. Used by "Call me" and by the
    reminder scheduler (services/reminders.py). Returns (ok, conversation_id or error text)."""
    lang = lang if lang in LANGS else "en-IN"
    variables = {"user_name": name or "friend", "preferred_language": LANGS[lang], "language_code": lang,
                 "greeting": greeting, "call_type": call_type, "reminder_schemes": reminder_schemes,
                 "call_ref": new_call_ref(phone, lang, name or "friend")}
    # Only the language is overridden. The greeting reaches the caller through the agent's first message
    # "{{greeting}}". A first_message override is not used: when the live agent does not allow it, ElevenLabs
    # still dials and then hangs up silently ("Override for field 'first_message' is not allowed by config").
    # If even the language override is refused before dialling, retry once without it.
    attempts = [{"agent": {"language": EL_LANG[lang]}}, None]
    masked = phone[:3] + "XXXXXX" + phone[-4:]
    for override in attempts:
        client_data = {"dynamic_variables": variables}
        if override:
            client_data["conversation_config_override"] = override
        try:
            r = requests.post(
                "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
                headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json"},
                json={"agent_id": config.AGENT_ID,
                      "agent_phone_number_id": config.AGENT_PHONE_NUMBER_ID,
                      "to_number": phone,
                      "conversation_initiation_client_data": client_data},
                timeout=20,
            )
            out = r.json() if r.content else {}
        except (requests.RequestException, ValueError) as e:
            print(f"[call] ElevenLabs unreachable: {e}", flush=True)
            return False, "ElevenLabs unreachable"
        refused = (not r.ok or out.get("success") is False) and "override" in str(out).lower() and not out.get("conversation_id")
        if not refused:
            break
        print(f"[call] override {override} not allowed by the agent; trying without it: {str(out)[:200]}", flush=True)
    if not r.ok or out.get("success") is False:
        print(f"[call] {masked} {call_type} failed {r.status_code}: {str(out)[:300]}", flush=True)
        return False, f"ElevenLabs refused ({r.status_code})"
    print(f"[call] {masked} {call_type} call started {out.get('conversation_id')} in {LANGS[lang]}", flush=True)
    return True, out.get("conversation_id") or ""
