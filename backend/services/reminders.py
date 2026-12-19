"""Reminder calls: "Gramsaathi will call you to remind you to apply".

After a kiosk visit or a phone call, the family is asked whether Gramsaathi may call them later. If they say yes, a
row goes into `call_reminders` (from the kiosk: routes/sessions.py; from the phone agent: the MCP tool
schedule_reminder). A background thread here places each call when it is due, in the family's language, so it works
with the website closed. Only the server needs to be running.

REMINDER_DELAY_SECONDS (.env) sets the wait; 60 seconds for testing, e.g. 7 days (604800) for real use.
"""
import threading, time
from datetime import datetime, timedelta

from pymongo import ReturnDocument

import config
from models import db

reminders = db["call_reminders"]
reminders.create_index([("status", 1), ("due_at", 1)])

MAX_TRIES = 3          # a failed call (busy line, ElevenLabs refused) is tried again this many times
RETRY_GAP = 120        # seconds between tries
POLL_SECONDS = 10

# The reminder call's first words, in the family's language. {name}: " Lakshmi" or ""; {schemes}: scheme names.
REMIND_GREETING = {
    "en-IN": "Namaste{name}! This is Gramsaathi. You spoke with me earlier about government schemes. I am calling to "
             "remind you to apply for {schemes}. Have you applied yet?",
    "hi-IN": "नमस्ते{name}! मैं ग्रामसाथी बोल रही हूँ। आपने पहले मुझसे सरकारी योजनाओं के बारे में बात की थी। मैं याद दिलाने के "
             "लिए फ़ोन कर रही हूँ कि {schemes} के लिए आवेदन करना है। क्या आपने आवेदन कर दिया?",
    "te-IN": "నమస్తే{name}! నేను గ్రామసాథి. మీరు ఇంతకు ముందు ప్రభుత్వ పథకాల గురించి నాతో మాట్లాడారు. {schemes} కోసం "
             "దరఖాస్తు చేయాలని గుర్తు చేయడానికి ఫోన్ చేశాను. మీరు దరఖాస్తు చేశారా?",
    "ta-IN": "வணக்கம்{name}! நான் கிராமசாத்தி. நீங்கள் முன்பு அரசு திட்டங்கள் பற்றி என்னிடம் பேசினீர்கள். {schemes} க்கு "
             "விண்ணப்பிக்க நினைவூட்டவே அழைக்கிறேன். நீங்கள் விண்ணப்பித்துவிட்டீர்களா?",
    "kn-IN": "ನಮಸ್ಕಾರ{name}! ನಾನು ಗ್ರಾಮಸಾಥಿ. ನೀವು ಮೊದಲು ಸರ್ಕಾರಿ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ನನ್ನ ಜೊತೆ ಮಾತಾಡಿದ್ದೀರಿ. {schemes} ಗೆ "
             "ಅರ್ಜಿ ಹಾಕಲು ನೆನಪಿಸಲು ಕರೆ ಮಾಡಿದ್ದೇನೆ. ನೀವು ಅರ್ಜಿ ಹಾಕಿದ್ದೀರಾ?",
    "mr-IN": "नमस्कार{name}! मी ग्रामसाथी बोलते. तुम्ही आधी माझ्याशी सरकारी योजनांबद्दल बोलला होतात. {schemes} साठी अर्ज "
             "करायची आठवण करून देण्यासाठी फोन केला आहे. तुम्ही अर्ज केला का?",
}
AND = {"en-IN": " and ", "hi-IN": " और ", "te-IN": " మరియు ", "ta-IN": " மற்றும் ", "kn-IN": " ಮತ್ತು ", "mr-IN": " आणि "}


def schedule(phone: str, language: str, name: str, schemes: list, source: str, **extra) -> dict:
    """schemes: [{"name", "name_local"?, "apply_at"?, "documents": [labels]?}]. Returns the stored reminder."""
    now = datetime.utcnow()
    row = {"phone": phone, "language": language, "name": name or "", "schemes": schemes[:4], "source": source,
           "status": "pending", "tries": 0, "created_at": now,
           "due_at": now + timedelta(seconds=config.REMINDER_DELAY_SECONDS), **extra}
    reminders.insert_one(row)
    return row


def _names(r: dict) -> list:
    lang = r.get("language", "en-IN")
    names = [s.get("name_local") or s["name"] for s in r["schemes"]]
    if lang != "en-IN" and not any(s.get("name_local") for s in r["schemes"]):
        try:                                   # booked by the phone agent: names arrive in English
            from services.translate import to_lang
            tr = to_lang([s["name"] for s in r["schemes"]], lang)
            names = [tr.get(s["name"], s["name"]) for s in r["schemes"]]
        except Exception as e:
            print(f"[reminder] could not translate scheme names: {e}", flush=True)
    return names


def _call(r: dict) -> tuple[bool, str]:
    from routes.voice_agent import place_call
    lang = r.get("language") if r.get("language") in REMIND_GREETING else "en-IN"
    names = _names(r)
    joined = AND[lang].join([", ".join(names[:-1]), names[-1]]) if len(names) > 1 else (names[0] if names else "")
    given = (r.get("name") or "").strip()
    greeting = REMIND_GREETING[lang].format(name=f" {given}" if given and given != "friend" else "", schemes=joined)
    # What the agent needs to help them apply, in English (it speaks it in the family's language).
    detail = "; ".join(
        f"{s['name']}" + (f" (apply at {s['apply_at']})" if s.get("apply_at") else "")
        + (f", documents: {', '.join(s['documents'])}" if s.get("documents") else "")
        for s in r["schemes"]) or "none"
    return place_call(r["phone"], lang, given or "friend", greeting, call_type="reminder", reminder_schemes=detail)


def _tick():
    now = datetime.utcnow()
    while True:
        # Claim one due reminder atomically, so two running backends never ring the same family twice.
        r = reminders.find_one_and_update({"status": "pending", "due_at": {"$lte": now}},
                                          {"$set": {"status": "calling", "claimed_at": now}, "$inc": {"tries": 1}},
                                          sort=[("due_at", 1)], return_document=ReturnDocument.AFTER)
        if not r:
            return
        ok, result = _call(r)
        if ok:
            reminders.update_one({"_id": r["_id"]}, {"$set": {"status": "called", "called_at": datetime.utcnow(),
                                                             "conversation_id": result}})
        elif r["tries"] < MAX_TRIES:
            reminders.update_one({"_id": r["_id"]}, {"$set": {"status": "pending", "last_error": result,
                                                             "due_at": datetime.utcnow() + timedelta(seconds=RETRY_GAP)}})
        else:
            reminders.update_one({"_id": r["_id"]}, {"$set": {"status": "failed", "last_error": result}})


def _loop():
    while True:
        try:
            _tick()
        except Exception as e:                 # never let the scheduler die
            print(f"[reminder] scheduler error: {e}", flush=True)
        time.sleep(POLL_SECONDS)


_started = False


def start():
    global _started
    if _started:
        return
    _started = True
    # A call stuck in "calling" (server stopped mid-call) goes back in the queue.
    reminders.update_many({"status": "calling", "claimed_at": {"$lt": datetime.utcnow() - timedelta(minutes=5)}},
                          {"$set": {"status": "pending"}})
    threading.Thread(target=_loop, name="reminder-calls", daemon=True).start()
    print(f"[reminder] scheduler running (calls {config.REMINDER_DELAY_SECONDS}s after a yes)", flush=True)
