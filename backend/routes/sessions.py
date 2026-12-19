"""Session lifecycle: start, chat (text), end → slip, plus resume / schemes / whatsapp / liveness / integrity."""
from flask import Blueprint, request, jsonify
from datetime import datetime
import base64, hashlib, re, uuid

import config

from models import sessions, schemes as schemes_col
from services import (claude_service, rules_engine, slip_generator, tts, stt, guardrails,
                      grievance, whatsapp, liveness, integrity, routing)
from config import USER_KEY_SALT
from services.auth import require_role

bp = Blueprint("sessions", __name__, url_prefix="/api/sessions")

OPENING_PROMPT = "(session started — greet and ask first question)"
FALLBACK_REPEAT = {
    "en-IN": "Sorry, could you say that again?",
    "hi-IN": "माफ़ कीजिए, क्या आप दोबारा बता सकते हैं?",
    "te-IN": "క్షమించండి, మళ్ళీ చెప్పగలరా?",
    "ta-IN": "மன்னிக்கவும், மீண்டும் சொல்ல முடியுமா?",
    "kn-IN": "ಕ್ಷಮಿಸಿ, ಮತ್ತೆ ಹೇಳಬಹುದೇ?",
    "mr-IN": "माफ करा, पुन्हा सांगाल का?",
}


def _get_all_schemes() -> list:
    return list(schemes_col.find({}, {"_id": 0}))


MAX_ANSWERS = 8  # hard cap on questions per family (gender + 7); most finish sooner because only deciding facts are asked
ASKABLE = set(claude_service.FACT_FIELDS)


def focus_fields(facts: dict) -> list:
    """Unknown facts that can still change a scheme result, most schemes affected first. Empty = nothing left to ask."""
    count: dict = {}
    for r in rules_engine.evaluate_report(_get_all_schemes(), facts):
        if r["result"] == "check_at_office":
            for f in r["missing"]:
                count[f] = count.get(f, 0) + 1
    fields = sorted((f for f in count if f in ASKABLE), key=lambda f: -count[f])
    if "state" not in facts:
        fields = ["state"] + [f for f in fields if f != "state"]        # decides which state schemes are shown at all
    if "gender" not in facts:
        fields = ["gender"] + [f for f in fields if f != "gender"]      # asked first: decides anna/akka and women's schemes
    return fields


def answers_given(conv: list) -> int:
    return sum(1 for m in conv if m["role"] == "user" and not str(m["content"]).startswith("("))


_voice_cache: dict = {}        # (language, text) -> base64 WAV; prompts like "show your Aadhaar" repeat a lot


def _b64_audio(text: str, lang: str):
    if not text:
        return None
    hit = _voice_cache.get((lang, text))
    if hit:
        return hit
    audio = tts.synthesize(text, lang)
    out = base64.b64encode(audio).decode() if audio else None
    if out:
        if len(_voice_cache) > 300:
            _voice_cache.pop(next(iter(_voice_cache)))
        _voice_cache[(lang, text)] = out
    return out


def warm_voices(texts: list, lang: str):
    """Voice these in the background now, so they play at once when needed later."""
    import threading
    threading.Thread(target=lambda: [_b64_audio(t, lang) for t in texts], daemon=True).start()


# First thing a new visitor hears: fixed per language, so "Start" needs no Claude call. Asks gender first.
OPENINGS = {
    "en-IN": "Hello! I am Gramsaathi. I will ask a few simple questions to find government help for your family. First, are you a man or a woman?",
    "te-IN": "నమస్కారం! నేను గ్రామసాథిని. మీ కుటుంబానికి ప్రభుత్వ సహాయం దొరికేలా కొన్ని చిన్న ప్రశ్నలు అడుగుతాను. ముందుగా, మీరు మగవారా, ఆడవారా?",
    "hi-IN": "नमस्ते! मैं ग्रामसाथी हूँ। आपके परिवार को सरकारी मदद दिलाने के लिए कुछ आसान सवाल पूछूँगी। पहले बताइए, आप आदमी हैं या औरत?",
    "ta-IN": "வணக்கம்! நான் கிராமசாத்தி. உங்கள் குடும்பத்துக்கு அரசு உதவி கிடைக்க சில எளிய கேள்விகள் கேட்கிறேன். முதலில், நீங்கள் ஆணா, பெண்ணா?",
    "kn-IN": "ನಮಸ್ಕಾರ! ನಾನು ಗ್ರಾಮಸಾಥಿ. ನಿಮ್ಮ ಕುಟುಂಬಕ್ಕೆ ಸರ್ಕಾರದ ಸಹಾಯ ಸಿಗಲು ಕೆಲವು ಸುಲಭ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳುತ್ತೇನೆ. ಮೊದಲು, ನೀವು ಗಂಡಸೇ, ಹೆಂಗಸೇ?",
    "mr-IN": "नमस्कार! मी ग्रामसाथी. तुमच्या कुटुंबाला सरकारी मदत मिळावी म्हणून काही सोपे प्रश्न विचारते. आधी सांगा, तुम्ही पुरुष आहात की बाई?",
}
_opening_audio: dict = {}       # lang -> base64 WAV, made once


def opening_audio(lang: str):
    if lang not in _opening_audio:
        a = _b64_audio(OPENINGS[lang], lang)
        if a:
            _opening_audio[lang] = a
        return a
    return _opening_audio[lang]


def warm_openings():
    """Voice every opening once in the background at startup, so the first Start is instant too."""
    import threading
    threading.Thread(target=lambda: [opening_audio(l) for l in OPENINGS], daemon=True).start()


def user_key(aadhaar_last4: str, dob: str) -> str | None:
    last4 = "".join(c for c in str(aadhaar_last4 or "") if c.isdigit())[-4:]
    dob = str(dob or "").strip()
    if len(last4) != 4 or integrity.age_from_dob(dob) is None:
        return None
    # ponytail: last4+DOB can collide across a big district; add a phone OTP if that matters
    return hashlib.sha256(f"{USER_KEY_SALT}|{last4}|{dob}".encode()).hexdigest()


def previous_visit(key: str, exclude_sid: str | None = None) -> dict | None:
    q = {"user_key": key, "facts": {"$nin": [{}, None]}}
    if exclude_sid:
        q["session_id"] = {"$ne": exclude_sid}
    return sessions.find_one(q, {"_id": 0, "conversation": 0}, sort=[("started_at", -1)])


# When a fact is corrected, the facts that were answered on top of it are no longer trustworthy.
# They are cleared (unless re-stated in the same turn) so Gramsaathi asks them again.
DEPENDENTS = {
    "marital_status": ["has_school_children", "children_classes", "is_pregnant_or_nursing", "first_or_second_child"],
    "gender": ["is_pregnant_or_nursing", "first_or_second_child"],
    "age": ["marital_status", "has_school_children", "children_classes", "is_pregnant_or_nursing"],
    "has_school_children": ["children_classes"],
    "is_farmer": ["land_acres"],
    "disability": ["disability_pct"],
    "household_bpl": ["has_ration_card"],
}


def merge_facts(old: dict, new: dict) -> dict:
    """old + this turn's facts. null clears a field; a changed field clears its dependents. One level deep."""
    merged = {**old, **new}
    for k, v in new.items():
        if k in old and old[k] not in (None, "") and old[k] != v:
            for dep in DEPENDENTS.get(k, []):
                if dep not in new:
                    merged.pop(dep, None)
    return {k: v for k, v in merged.items() if v is not None}


def _new_session(lang: str, facts: dict | None = None, key: str | None = None, prev: dict | None = None):
    session_id = str(uuid.uuid4())
    facts = facts or {}
    first_user = OPENING_PROMPT
    if prev:
        first_user = ("(returning visitor — greet them warmly as someone who came before, "
                      "then ask the next question that is not already known)")
    sessions.insert_one({
        "session_id": session_id, "language": lang,
        "started_at": datetime.utcnow(), "last_active": datetime.utcnow(),
        "conversation": [], "facts": facts, "slip": None, "done": False,
        "user_key": key, "returning_from": prev["session_id"] if prev else None,
        "injection_attempts": 0, "fact_changes": {},
    })
    if not prev and not facts and lang in OPENINGS:
        opening = OPENINGS[lang]          # fixed: instant, and always asks gender first
    else:
        result = claude_service.extract_and_respond([{"role": "user", "content": first_user}],
                                                    language=lang, known_facts=facts,
                                                    focus_fields=focus_fields(facts), questions_left=MAX_ANSWERS)
        opening = result.get("next_question") or FALLBACK_REPEAT.get(lang, "Which state do you live in?")
    sessions.update_one({"session_id": session_id}, {"$set": {"conversation": [
        {"role": "user", "content": first_user},
        {"role": "assistant", "content": opening},
    ]}})
    return session_id, opening


# ── Start session ─────────────────────────────────────────────────────────────

@bp.post("/start")
def start_session():
    lang = (request.get_json(silent=True) or {}).get("language", "en-IN")
    session_id, opening = _new_session(lang)
    audio = opening_audio(lang) if opening == OPENINGS.get(lang) else _b64_audio(opening, lang)
    return jsonify({"session_id": session_id, "question": opening, "audio_b64": audio})


# ── Speech-to-text for the web kiosk (browser sends 16 kHz mono WAV) ──────────

@bp.post("/transcribe")
def transcribe():
    f = request.files.get("audio")
    if not f:
        return jsonify({"error": "audio file required"}), 400
    wav = f.read()
    if len(wav) < 1000:
        return jsonify({"error": "audio too short"}), 400
    try:
        text, lang = stt.transcribe(wav, request.form.get("language", "unknown"))
    except Exception as e:
        return jsonify({"error": f"speech-to-text failed: {e}"}), 502
    return jsonify({"text": text, "language": lang})


# ── Resume (returning user) ───────────────────────────────────────────────────

def _norm_code(code) -> str:
    return "".join(c for c in str(code or "").upper() if c.isalnum())


def visit_by_code(code: str) -> dict | None:
    """The visit whose printed slip carries this family code."""
    code = _norm_code(code)
    if len(code) != 8:
        return None
    return sessions.find_one({"slip.family_code": code}, {"_id": 0}, sort=[("started_at", -1)])


def _history(session_id: str) -> list:
    """The earlier visit's questions and answers, without the hidden opening instruction."""
    s = sessions.find_one({"session_id": session_id}, {"_id": 0, "conversation": 1}) or {}
    return [{"role": m["role"], "content": m["content"]} for m in s.get("conversation", [])
            if m.get("content") and not (m["role"] == "user" and str(m["content"]).startswith("("))]


@bp.post("/resume")
def resume_session():
    """A family that came before continues where it stopped. Found either by the family code printed on its
    slip, or by Aadhaar last 4 digits + date of birth (only a salted hash of those is stored)."""
    data = request.get_json(silent=True) or {}
    lang = data.get("language", "en-IN")
    if data.get("family_code"):
        prev = visit_by_code(data["family_code"])
        if not prev:
            return jsonify({"returning": False, "error": "No visit found with this family code. Check the code on the slip."}), 404
        key = prev.get("user_key")
    else:
        key = user_key(data.get("aadhaar_last4"), data.get("dob"))
        if not key:
            return jsonify({"error": "Give the family code, or Aadhaar last 4 digits and date of birth (DD/MM/YYYY)."}), 400
        prev = previous_visit(key)
        if not prev:
            return jsonify({"returning": False, "error": "No earlier visit found for this Aadhaar and date of birth."}), 404
    facts = prev.get("facts", {})
    session_id, opening = _new_session(lang, facts=facts, key=key, prev=prev)
    return jsonify({
        "returning": True, "session_id": session_id, "question": opening,
        "audio_b64": _b64_audio(opening, lang),
        "prior_facts": facts,
        "history": _history(prev["session_id"]),
        "last_visit": prev["started_at"].isoformat() if prev.get("started_at") else None,
        "previous_family_code": (prev.get("slip") or {}).get("family_code"),
    })


# ── Text chat ─────────────────────────────────────────────────────────────────

@bp.post("/<session_id>/chat")
def chat(session_id: str):
    data = request.get_json(silent=True) or {}
    user_msg = str(data.get("text", "")).strip()
    if not user_msg:
        return jsonify({"error": "text is required"}), 400

    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        return jsonify({"error": "session not found"}), 404
    if session.get("done"):
        return jsonify({"error": "session already ended"}), 400
    lang = session.get("language", "en-IN")

    if guardrails.check_injection(user_msg):
        print(f"[guardrails] injection attempt blocked: {user_msg[:100]!r}", flush=True)
        sessions.update_one({"session_id": session_id}, {"$inc": {"injection_attempts": 1}})
        integ = integrity.refresh(session_id)
        reply = FALLBACK_REPEAT.get(lang, FALLBACK_REPEAT["en-IN"])
        return jsonify({"reply": reply, "audio_b64": None, "done": False,
                        "facts": session.get("facts", {}), "blocked": True, "integrity": integ})

    old_facts = session.get("facts", {})
    conv = session.get("conversation", [])
    conv.append({"role": "user", "content": user_msg})

    answered = answers_given(conv)
    result = claude_service.extract_and_respond(conv, language=lang, known_facts=old_facts,
                                                focus_fields=focus_fields(old_facts),
                                                questions_left=max(0, MAX_ANSWERS - answered))

    new_facts = guardrails.sanitize_facts(merge_facts(old_facts, result.get("facts") or {}))
    reply = result.get("next_question", "")
    done = bool(result.get("done", False))
    # Stop when the budget is spent or no unknown fact can change a result (a complaint just filed still gets its reply).
    if not done and (answered >= MAX_ANSWERS or (not focus_fields(new_facts) and not result.get("grievance"))):
        print(f"[chat] ending after {answered} answers (budget or nothing left to decide)", flush=True)
        done, reply = True, ""

    changes = {f"fact_changes.{k}": 1 for k, v in new_facts.items()
               if k in old_facts and old_facts[k] not in (None, "") and old_facts[k] != v}

    conv.append({"role": "assistant", "content": reply})
    upd = {"$set": {"conversation": conv, "facts": new_facts, "last_active": datetime.utcnow()}}
    if changes:
        upd["$inc"] = changes
    sessions.update_one({"session_id": session_id}, upd)

    response = {"reply": reply, "done": done, "facts": new_facts}

    if result.get("grievance"):
        try:
            g = grievance.file(user_msg, session_id=session_id, language=lang)
            r = routing.status_view(g)
            response["grievance"] = {"ticket": g["ticket"], "issue_type": g["issue_type"],
                                     "scheme": g["scheme"], "summary_en": g["summary_en"],
                                     "office": r.get("office"), "helpline": r.get("helpline"), "sla_days": r.get("sla_days"),
                                     "related": g.get("related")}
        except Exception as e:
            print(f"[grievance] filing failed: {e}", flush=True)

    response["integrity"] = integrity.refresh(session_id)
    response["audio_b64"] = _b64_audio(reply, lang)

    if done:
        response["slip"] = _generate_slip(session_id, new_facts, lang)

    return jsonify(response)


# ── End session explicitly ────────────────────────────────────────────────────

@bp.post("/<session_id>/end")
def end_session(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        return jsonify({"error": "session not found"}), 404
    slip = _generate_slip(session_id, session.get("facts", {}), session.get("language", "en-IN"))
    return jsonify({"slip": slip})


@bp.get("/<session_id>/slip")
def get_slip(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        return jsonify({"error": "session not found"}), 404
    if not session.get("slip"):
        return jsonify({"error": "slip not generated yet"}), 404
    return jsonify(session["slip"])


# ── Scheme matcher report (all schemes with gaps) ────────────────────────────

@bp.get("/<session_id>/schemes")
def scheme_report(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"_id": 0, "facts": 1})
    if not session:
        return jsonify({"error": "session not found"}), 404
    report = rules_engine.evaluate_report(_get_all_schemes(), session.get("facts", {}))
    return jsonify({
        "likely":         [r for r in report if r["result"] == "likely"],
        "check_at_office": [r for r in report if r["result"] == "check_at_office"],
        "not_eligible":   [r for r in report if r["result"] == "does_not_apply"],
        "monthly_benefit_total": sum(r.get("benefit_amount_monthly") or 0
                                     for r in report if r["result"] == "likely"),
    })


@bp.post("/<session_id>/explain")
def explain_plan(session_id: str):
    """Read the action plan aloud: {steps: [str]} -> {text, audio_b64} in the session language."""
    session = sessions.find_one({"session_id": session_id}, {"_id": 0, "language": 1})
    if not session:
        return jsonify({"error": "session not found"}), 404
    steps = [str(x)[:300] for x in ((request.get_json(silent=True) or {}).get("steps") or [])][:8]
    if not steps:
        return jsonify({"error": "steps required"}), 400
    lang = session.get("language", "en-IN")
    try:
        text = claude_service.spoken_plan(steps, lang)
    except Exception as e:
        return jsonify({"error": f"could not prepare the explanation: {e}"}), 502
    return jsonify({"text": text, "audio_b64": _b64_audio(text, lang)})


# ── WhatsApp slip delivery ────────────────────────────────────────────────────

@bp.post("/<session_id>/whatsapp")
def send_whatsapp(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        return jsonify({"error": "session not found"}), 404
    slip = session.get("slip") or _generate_slip(session_id, session.get("facts", {}),
                                                  session.get("language", "en-IN"))
    phone = (request.get_json(silent=True) or {}).get("phone")
    out = whatsapp.deliver(slip, slip_generator.whatsapp_text(slip), phone)
    if out.get("error"):
        return jsonify(out), 400
    sessions.update_one({"session_id": session_id}, {"$set": {"whatsapp": {
        "sent": out["sent"], "via": out["via"], "at": datetime.utcnow(),
        "phone_last2": (whatsapp.normalize_phone(phone) or "")[-2:] if phone else None,
    }}})
    return jsonify(out)


# ── Liveness ──────────────────────────────────────────────────────────────────

@bp.post("/<session_id>/liveness")
def check_liveness(session_id: str):
    if not sessions.find_one({"session_id": session_id}, {"_id": 1}):
        return jsonify({"error": "session not found"}), 404
    if request.is_json:
        try:
            frames = [base64.b64decode(b) for b in (request.get_json() or {}).get("frames_b64", [])]
        except Exception:
            return jsonify({"error": "invalid base64 in frames_b64"}), 400
    else:
        frames = [f.read() for f in request.files.getlist("frames")]
    frames = [f for f in frames if f]
    if len(frames) < 2:
        return jsonify({"error": "send at least 2 frames"}), 400
    try:
        res = liveness.check(frames)
    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": f"liveness failed: {e}"}), 500
    res["checked_at"] = datetime.utcnow().isoformat()
    sessions.update_one({"session_id": session_id}, {"$set": {"liveness": res}})
    res["integrity"] = integrity.refresh(session_id)
    return jsonify(res)


# ── Integrity ─────────────────────────────────────────────────────────────────

@bp.get("/<session_id>/integrity")
def get_integrity(session_id: str):
    if not sessions.find_one({"session_id": session_id}, {"_id": 1}):
        return jsonify({"error": "session not found"}), 404
    return jsonify(integrity.refresh(session_id))


# ── Get / list ────────────────────────────────────────────────────────────────

@bp.get("/<session_id>")
def get_session(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"_id": 0, "user_key": 0})
    if not session:
        return jsonify({"error": "not found"}), 404
    return jsonify(session)


@bp.get("/")
@require_role()
def list_sessions():
    limit = int(request.args.get("limit", 20))
    cursor = sessions.find({}, {"_id": 0, "conversation": 0, "user_key": 0}).sort("started_at", -1).limit(limit)
    return jsonify(list(cursor))


# ── Internal helper ───────────────────────────────────────────────────────────

def _generate_slip(session_id: str, facts: dict, lang: str) -> dict:
    scheme_results = rules_engine.evaluate_all(_get_all_schemes(), facts)
    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    doc_mismatches = session.get("doc_mismatches", [])
    integ = integrity.refresh(session_id)

    slip = slip_generator.generate(session={"language": lang}, scheme_results=scheme_results,
                                   doc_mismatches=doc_mismatches)
    slip["integrity_status"] = integ["status"]
    slip["grievance_tickets"] = session.get("grievances", [])

    sessions.update_one({"session_id": session_id},
                        {"$set": {"slip": slip, "done": True, "ended_at": datetime.utcnow()}})

    from models import analytics
    analytics.insert_one({
        "ts": datetime.utcnow(), "language": lang,
        "schemes_matched": len(scheme_results),
        "schemes_likely": len([r for r in scheme_results if r["result"] == "likely"]),
        "blocking_issues": [m["field"] for m in doc_mismatches],
        "integrity": integ["status"],
    })
    return slip


# ── Reminder call: "Shall Gramsaathi call you to remind you to apply?" ─────────────────────────────────────

REMIND_ASK = {
    "en-IN": "Shall I call you on your phone after some days, to remind you to apply for these schemes? Say yes or no.",
    "hi-IN": "क्या मैं कुछ दिन बाद आपको फ़ोन करके याद दिलाऊँ कि इन योजनाओं के लिए आवेदन करना है? हाँ या ना बोलिए।",
    "te-IN": "ఈ పథకాలకు దరఖాస్తు చేయమని గుర్తు చేయడానికి, కొన్ని రోజుల తర్వాత మీకు ఫోన్ చేయమంటారా? అవును లేదా వద్దు చెప్పండి.",
    "ta-IN": "இந்த திட்டங்களுக்கு விண்ணப்பிக்க நினைவூட்ட, சில நாட்கள் கழித்து உங்களுக்கு போன் செய்யட்டுமா? ஆம் அல்லது வேண்டாம் சொல்லுங்கள்.",
    "kn-IN": "ಈ ಯೋಜನೆಗಳಿಗೆ ಅರ್ಜಿ ಹಾಕಲು ನೆನಪಿಸಲು, ಕೆಲವು ದಿನಗಳ ನಂತರ ನಿಮಗೆ ಫೋನ್ ಮಾಡಲೇ? ಹೌದು ಅಥವಾ ಬೇಡ ಹೇಳಿ.",
    "mr-IN": "या योजनांसाठी अर्ज करायची आठवण करून द्यायला, काही दिवसांनी तुम्हाला फोन करू का? हो किंवा नाही सांगा.",
}
REMIND_YES = {
    "en-IN": "Okay. I will call you to remind you. Thank you!",
    "hi-IN": "ठीक है। मैं आपको याद दिलाने के लिए फ़ोन करूँगी। धन्यवाद!",
    "te-IN": "సరే. గుర్తు చేయడానికి మీకు ఫోన్ చేస్తాను. ధన్యవాదాలు!",
    "ta-IN": "சரி. நினைவூட்ட உங்களுக்கு போன் செய்கிறேன். நன்றி!",
    "kn-IN": "ಸರಿ. ನೆನಪಿಸಲು ನಿಮಗೆ ಫೋನ್ ಮಾಡುತ್ತೇನೆ. ಧನ್ಯವಾದಗಳು!",
    "mr-IN": "ठीक आहे. आठवण करून द्यायला मी तुम्हाला फोन करेन. धन्यवाद!",
}
REMIND_NO = {
    "en-IN": "Okay, no call. All the best with your application!",
    "hi-IN": "ठीक है, फ़ोन नहीं करूँगी। आवेदन के लिए शुभकामनाएँ!",
    "te-IN": "సరే, ఫోన్ చేయను. మీ దరఖాస్తుకు శుభాకాంక్షలు!",
    "ta-IN": "சரி, போன் செய்ய மாட்டேன். உங்கள் விண்ணப்பத்துக்கு வாழ்த்துகள்!",
    "kn-IN": "ಸರಿ, ಫೋನ್ ಮಾಡುವುದಿಲ್ಲ. ನಿಮ್ಮ ಅರ್ಜಿಗೆ ಶುಭಾಶಯಗಳು!",
    "mr-IN": "ठीक आहे, फोन करणार नाही. अर्जासाठी शुभेच्छा!",
}
REMIND_PHONE = {
    "en-IN": "Please type your mobile number, then press Yes.",
    "hi-IN": "कृपया अपना मोबाइल नंबर लिखिए, फिर हाँ दबाइए।",
    "te-IN": "దయచేసి మీ మొబైల్ నంబర్ టైప్ చేసి, అవును నొక్కండి.",
    "ta-IN": "உங்கள் மொபைல் எண்ணை டைப் செய்து, ஆம் அழுத்துங்கள்.",
    "kn-IN": "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಮೊಬೈಲ್ ನಂಬರ್ ಟೈಪ್ ಮಾಡಿ, ಹೌದು ಒತ್ತಿ.",
    "mr-IN": "कृपया तुमचा मोबाइल नंबर लिहा, मग हो दाबा.",
}
# Spoken yes / no in the kiosk languages. "No" is checked first ("vaddu", "nahi", "illa"…).
_NO_WORDS = re.compile(r"\b(no|nope|don'?t|not now|later)\b|नहीं|ना\b|नको|नाही|వద్దు|లేదు|కాదు|வேண்டாம்|இல்லை|ಬೇಡ|ಇಲ್ಲ", re.I)
_YES_WORDS = re.compile(r"\b(yes|yeah|ok|okay|sure|please)\b|हाँ|हां|जी|ठीक|हो\b|होय|అవును|సరే|చేయండి|ఔను|ஆம்|சரி|ஆமா|ಹೌದು|ಸರಿ|ಮಾಡಿ", re.I)


def _yes_no(text: str) -> str | None:
    t = str(text or "").strip()
    if _NO_WORDS.search(t):
        return "no"
    if _YES_WORDS.search(t):
        return "yes"
    return None


@bp.post("/<session_id>/reminder/ask")
def reminder_ask(session_id: str):
    session = sessions.find_one({"session_id": session_id}, {"language": 1, "reminder": 1})
    if not session:
        return jsonify({"error": "session not found"}), 404
    lang = session.get("language", "en-IN")
    from routes.voice_agent import _calling_ready, _demo_phone
    say = REMIND_ASK.get(lang, REMIND_ASK["en-IN"])
    return jsonify({"say": say, "audio": _b64_audio(say, lang), "available": _calling_ready(),
                    "needs_phone": not _demo_phone(), "already": (session.get("reminder") or {}).get("answer")})


@bp.post("/<session_id>/reminder")
def reminder_answer(session_id: str):
    """{answer: "yes"|"no"} from the buttons, or {text} from the microphone; {phone} when no fixed demo number."""
    from routes.voice_agent import _calling_ready, _demo_phone, _phone
    from services import reminders
    session = sessions.find_one({"session_id": session_id}, {"_id": 0})
    if not session:
        return jsonify({"error": "session not found"}), 404
    lang = session.get("language", "en-IN")
    data = request.get_json(silent=True) or {}
    answer = data.get("answer") if data.get("answer") in ("yes", "no") else _yes_no(data.get("text"))
    if not answer:                                    # unclear: ask again
        say = REMIND_ASK.get(lang, REMIND_ASK["en-IN"])
        return jsonify({"answer": None, "say": say, "audio": _b64_audio(say, lang)})
    if answer == "no":
        sessions.update_one({"session_id": session_id}, {"$set": {"reminder": {"answer": "no", "at": datetime.utcnow()}}})
        say = REMIND_NO.get(lang, REMIND_NO["en-IN"])
        return jsonify({"answer": "no", "say": say, "audio": _b64_audio(say, lang)})
    if not _calling_ready():
        return jsonify({"error": "Phone calls are not set up yet."}), 503
    phone = _demo_phone() or _phone(data.get("phone"))
    if not phone:
        say = REMIND_PHONE.get(lang, REMIND_PHONE["en-IN"])
        return jsonify({"answer": "yes", "needs_phone": True, "say": say, "audio": _b64_audio(say, lang)})
    slip = session.get("slip") or _generate_slip(session_id, session.get("facts", {}), lang)
    labels = slip.get("carry_these") or []
    schemes = [{"name": s["name"], "name_local": s.get("name_local"), "apply_at": s.get("apply_at"), "documents": labels}
               for s in slip.get("schemes_likely", [])] or \
              [{"name": s["name"], "name_local": s.get("name_local"), "apply_at": s.get("apply_at"), "documents": labels}
               for s in slip.get("schemes_check", [])]
    applied = (session.get("apply") or {}).get("scheme")
    if applied:                                       # the scheme they just applied for comes first
        docs = [d.get("label") for d in (session.get("apply") or {}).get("docs", []) if d.get("label")]
        local = next((x.get("name_local") for x in schemes if x["name"] == applied["name"]), None)
        schemes = [{"name": applied["name"], "name_local": local, "apply_at": applied.get("apply_at"),
                    "documents": docs or labels}] + [x for x in schemes if x["name"] != applied["name"]]
    if not schemes:
        say = REMIND_NO.get(lang, REMIND_NO["en-IN"])
        return jsonify({"answer": "no", "say": say, "audio": _b64_audio(say, lang), "reason": "no schemes"})
    facts = session.get("facts") or {}
    # Kept with the family's Aadhaar record (the same key the "returning family" lookup uses).
    row = reminders.schedule(phone, lang, str(facts.get("name") or ""), schemes, "kiosk",
                             session_id=session_id, user_key=session.get("user_key"),
                             family_code=slip.get("family_code"))
    sessions.update_one({"session_id": session_id}, {"$set": {"reminder": {
        "answer": "yes", "at": datetime.utcnow(), "due_at": row["due_at"], "phone_last4": phone[-4:]}}})
    say = REMIND_YES.get(lang, REMIND_YES["en-IN"])
    return jsonify({"answer": "yes", "scheduled": True, "say": say, "audio": _b64_audio(say, lang),
                    "in_seconds": config.REMINDER_DELAY_SECONDS, "phone_last4": phone[-4:]})
