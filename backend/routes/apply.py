"""
Guided application, after the questions are done:
  POST /api/sessions/<id>/apply/offer   {}                     -> {schemes, say, audio_b64}
  POST /api/sessions/<id>/apply/start   {text} | {scheme_id}   -> {matched, scheme, docs, current, say, audio_b64}
  POST /api/sessions/<id>/apply/scan    multipart image=<jpg> [auto=1]
                                          -> {accepted, reason?, warning?, seen, extracted, docs, current, say, audio_b64, result?}
     Refused (accepted=false) when it is the wrong kind of card, unreadable, or in someone else's name.
     A child's / spouse's document with no link to the applicant is accepted but flagged (warning + final mismatch).
  POST /api/sessions/<id>/apply/skip    {}                     -> same shape as scan
  GET  /api/sessions/<id>/apply                                -> current application state
The server holds the state (session.apply), so the kiosk only ever shows "the current document".
"""
import re
from datetime import datetime
from flask import Blueprint, request, jsonify

from models import sessions, schemes as schemes_col
from services import rules_engine, apply_service, integrity, slip_generator, doc_checks
from routes.sessions import _b64_audio
from routes.documents import _compare_stored_docs, _apply_aadhaar

bp = Blueprint("apply", __name__, url_prefix="/api/sessions")


def _session(sid: str):
    return sessions.find_one({"session_id": sid}, {"_id": 0, "conversation": 0})


def _candidates(facts: dict) -> list:
    report = rules_engine.evaluate_report(list(schemes_col.find({}, {"_id": 0})), facts)
    return [r for r in report if r["result"] != "does_not_apply"]


def _doc_list(documents: list, prompts: dict) -> list:
    ids = list(dict.fromkeys(documents))
    if "aadhaar" in ids and "age_proof" in ids:
        ids.remove("age_proof")            # Aadhaar carries the date of birth
    return [{"id": d, "label": apply_service.label(d), "status": "pending",
             "prompt": prompts.get(d) or f"Please show your {apply_service.label(d)} to the camera."} for d in ids]


def _public(app: dict) -> dict:
    return {"scheme": app["scheme"], "docs": app["docs"], "current": app["current"],
            "result": app.get("result")}


def _advance(sid: str, app: dict, lang: str, lead: str = "") -> dict:
    """Move to the next pending document, or finish. Returns the response body."""
    nxt = next((i for i, d in enumerate(app["docs"]) if d["status"] == "pending"), None)
    app["current"] = nxt
    if nxt is None:
        app["result"] = _finish(sid, app, lang)
        say = app["result"]["say"]
    else:
        say = f"{lead} {app['docs'][nxt]['prompt']}".strip()
    sessions.update_one({"session_id": sid}, {"$set": {"apply": app}})
    return {**_public(app), "say": say, "audio_b64": _b64_audio(say, lang)}


def _finish(sid: str, app: dict, lang: str) -> dict:
    session = _session(sid)
    all_docs = session.get("docs") or {}
    scanned = [d["id"] for d in app["docs"] if d["status"] == "scanned"]
    missing = [d["id"] for d in app["docs"] if d["status"] == "missing"]
    # Compare only this application's documents that belong to the applicant.
    mine = {d: all_docs[d] for d in scanned if d in all_docs and d not in apply_service.NOT_APPLICANT}
    mismatches = _compare_stored_docs(mine) if len(mine) >= 2 else []
    for d in app["docs"]:                  # family-link and Aadhaar-number problems found while scanning
        if d["status"] == "scanned":
            mismatches += d.get("issues") or []

    scheme = schemes_col.find_one({"id": app["scheme"]["id"]}, {"_id": 0}) or app["scheme"]
    try:
        out = apply_service.explain_outcome(scheme, scanned, missing, mismatches, lang)
    except Exception as e:
        print(f"[apply] explain failed: {e}", flush=True)
        out = {"status": "fix_first" if mismatches else "missing_documents" if missing else "ready",
               "say": "", "steps": []}
    out.update({"mismatches": mismatches, "missing": missing, "apply_at": scheme.get("apply_at"),
                "finished_at": datetime.utcnow().isoformat()})

    upd = {"doc_mismatches": mismatches}
    slip = session.get("slip")
    if slip:                               # keep the printed slip in step (same family code)
        slip["fix_first"] = slip_generator.fix_lines(mismatches, "en-IN")
        slip["fix_first_local"] = slip_generator.fix_lines(mismatches, slip.get("language", "en-IN"))
        slip["applying_for"] = scheme["name"]
        slip_generator.localize(slip)      # rebuilds print_text in the family's language
        upd["slip"] = slip
    sessions.update_one({"session_id": sid}, {"$set": upd})
    out["integrity"] = integrity.refresh(sid)
    return out


@bp.post("/<sid>/apply/offer")
def offer(sid: str):
    session = _session(sid)
    if not session:
        return jsonify({"error": "session not found"}), 404
    lang = session.get("language", "en-IN")
    cands = _candidates(session.get("facts", {}))
    if not cands:
        return jsonify({"schemes": [], "say": "", "audio_b64": None})
    try:
        say = apply_service.offer(cands, lang)
    except Exception as e:
        return jsonify({"error": f"could not prepare the scheme list: {e}"}), 502
    return jsonify({"schemes": cands, "say": say, "audio_b64": _b64_audio(say, lang)})


@bp.post("/<sid>/apply/start")
def start(sid: str):
    session = _session(sid)
    if not session:
        return jsonify({"error": "session not found"}), 404
    lang = session.get("language", "en-IN")
    data = request.get_json(silent=True) or {}
    text, scheme_id = str(data.get("text") or "").strip()[:500], data.get("scheme_id")
    if not text and not scheme_id:
        return jsonify({"error": "text or scheme_id required"}), 400

    cands = _candidates(session.get("facts", {}))
    if not cands:
        return jsonify({"error": "no schemes to apply for yet"}), 400
    pool = [c for c in cands if c["id"] == scheme_id] if scheme_id else cands
    if scheme_id and not pool:
        return jsonify({"error": "that scheme is not in the family's list"}), 400
    try:
        pick = apply_service.pick_scheme(text or pool[0]["name"], pool, lang)
    except Exception as e:
        return jsonify({"error": f"could not understand the scheme: {e}"}), 502
    if not pick["scheme_id"]:
        say = pick.get("say") or "Which scheme would you like to apply for?"
        return jsonify({"matched": False, "say": say, "audio_b64": _b64_audio(say, lang)})

    chosen = next(c for c in cands if c["id"] == pick["scheme_id"])
    app = {"scheme": {"id": chosen["id"], "name": chosen["name"], "apply_at": chosen.get("apply_at"),
                      "result": chosen["result"], "benefit_amount_monthly": chosen.get("benefit_amount_monthly")},
           "docs": _doc_list(chosen.get("documents", []), pick["doc_prompts"]),
           "current": 0, "started_at": datetime.utcnow().isoformat(), "result": None}
    already = session.get("docs") or {}
    for d in app["docs"]:                  # a card read earlier in this visit is not asked for again
        if d["id"] in already:
            d.update(status="scanned", extracted=already[d["id"]], reused=True)
    return jsonify({"matched": True, **_advance(sid, app, lang, lead=pick.get("say") or "")})


def _current(sid: str):
    session = _session(sid)
    if not session:
        return None, None, (jsonify({"error": "session not found"}), 404)
    app = session.get("apply")
    if not app or app.get("current") is None:
        return None, None, (jsonify({"error": "no document is being asked for; start an application first"}), 400)
    return session, app, None


@bp.post("/<sid>/apply/scan")
def scan(sid: str):
    session, app, err = _current(sid)
    if err:
        return err
    f = request.files.get("image")
    img = f.read() if f else b""
    if not img:
        return jsonify({"error": "image file required"}), 400
    lang = session.get("language", "en-IN")
    doc = app["docs"][app["current"]]
    stored = {k: v for k, v in (session.get("docs") or {}).items() if k != doc["id"]}
    ref = applicant_ref(stored)
    try:
        r = apply_service.read_document(img, doc["id"], lang, applicant=(ref or {}).get("name"))
    except Exception as e:
        return jsonify({"error": f"could not read the document: {e}"}), 502

    def reject(reason: str, say: str, seen: str):
        doc["tries"] = doc.get("tries", 0) + 1
        sessions.update_one({"session_id": sid}, {"$set": {"apply": app}})
        return jsonify({**_public(app), "accepted": False, "reason": reason, "seen": seen, "tries": doc["tries"],
                        "say": say, "audio_b64": _b64_audio(say, lang)})

    fields, label = r["fields"], doc["label"]
    if request.form.get("auto") == "1" and not r["is_document"]:
        # The camera took a photo but no document could be made out (too blurry, too far, or a face).
        # Ask again in their language, but do not count it as a try at the wrong card.
        say = r["retry_say"] or f"I could not see the {label}. Please show it again, close to the camera and still."
        return jsonify({**_public(app), "accepted": False, "reason": "nothing", "seen": r["seen"],
                        "say": say, "audio_b64": _b64_audio(say, lang)})
    if not r["right_kind"]:
        return reject("wrong_document", r["retry_say"] or f"This looks like a {r['seen']}. Please show your {label}.",
                      r["seen"])
    if not r["ok"] or r["id_problem"] == "format":
        return reject("unreadable", r["retry_say"] or f"Please hold the {label} closer to the camera, flat and still.",
                      r["seen"] if r["ok"] else f"{r['seen']} (not readable)")

    issues, warning, lead = [], None, ""
    if r["id_problem"] == "checksum":
        # A misread digit also fails the check, so ask once more before flagging it.
        doc["checksum_fails"] = doc.get("checksum_fails", 0) + 1
        if doc["checksum_fails"] < 2:
            return reject("unreadable", r["retry_say"] or f"Please hold the {label} closer so the number is clear.",
                          f"{label}: number not clear")
        issues.append({"doc1": doc["id"], "doc2": doc["id"], "field": "Aadhaar number", "value1": f"…{fields.get('id_last4', '')}",
                       "value2": "fails the Aadhaar check digit",
                       "issue": "The 12-digit number failed the Aadhaar check digit: it may be misprinted or not genuine. "
                                "Check the original at the office."})
        warning = "Aadhaar number failed the check digit. Verify the original."

    if doc["id"] in apply_service.NOT_APPLICANT:
        ref_names = family_names(stored)
        link, why = doc_checks.family_check(fields, ref_names)
        if link == "unlinked":
            whose = fields.get("name") or "someone else"
            issues.append({"doc1": "aadhaar" if "aadhaar" in stored else doc["id"], "doc2": doc["id"], "field": "Family link",
                           "value1": (ref or {}).get("name") or "applicant", "value2": whose,
                           "issue": f"The {label} is for {whose}; no name on it matches the applicant or their family. "
                                    "Carry a ration card or birth certificate that shows the relation."})
            warning = f"{label} is for {whose}: no link to {(ref or {}).get('name', 'the applicant')} found"
            lead = r["family_say"] or (f"This {label} is for {whose}. It does not show your name or a parent's name that "
                                       "matches yours, so the office may ask for proof of the relation.")
        fields["family_link"] = link if not why else f"{link}: {why}"
    elif ref:
        level, m = doc_checks.owner_check(fields, ref)
        if level == "different":
            return reject("not_owner", r["not_owner_say"] or f"This {label} is in the name of {fields.get('name')}, "
                                       f"not {ref.get('name')}. Please show the {label} in your own name.",
                          f"{label} in the name of {fields.get('name')} (applicant: {ref.get('name')})")
        if level == "similar":
            warning = m["issue"]
        if doc_checks.dob_differs(fields, ref):
            warning = f"Date of birth differs: {ref.get('dob')} vs {fields.get('dob')}"

    doc["issues"] = issues
    sessions.update_one({"session_id": sid}, {"$set": {f"docs.{doc['id']}": fields}})
    returning = None
    if doc["id"] == "aadhaar":
        returning = _apply_aadhaar(sid, _session(sid), fields)
    doc["status"], doc["extracted"] = "scanned", fields
    body = _advance(sid, app, lang, lead=lead)
    return jsonify({**body, "accepted": True, "seen": r["seen"], "extracted": fields, "warning": warning,
                    "returning_user": returning})


def applicant_ref(docs: dict) -> dict | None:
    """The applicant's own details: Aadhaar if read, else the first own document with a name."""
    if (docs.get("aadhaar") or {}).get("name"):
        return docs["aadhaar"]
    return next((f for d, f in docs.items() if d not in apply_service.NOT_APPLICANT and (f or {}).get("name")), None)


def family_names(docs: dict) -> list:
    """Names that tie a child's / spouse's document to the applicant: their own names, the S/O / W/O name on
    their Aadhaar, and every member on their ration card."""
    out = []
    for d, f in docs.items():
        if d in apply_service.NOT_APPLICANT or not f:
            continue
        out += doc_checks.names_of(f)
        if f.get("relative_name"):
            out.append(f["relative_name"])
    return list(dict.fromkeys(out))


@bp.post("/<sid>/apply/skip")
def skip(sid: str):
    session, app, err = _current(sid)
    if err:
        return err
    app["docs"][app["current"]]["status"] = "missing"
    return jsonify({**_advance(sid, app, session.get("language", "en-IN")), "accepted": None})


# Ways of saying "I don't have it" (or plain "no") in each kiosk language, as speech-to-text writes them.
DONT_HAVE = re.compile(
    r"don'?t have|do not have|not with me|i lost|haven'?t got|\bno\b|\bnope\b|skip|"
    r"లేదు|లేవు|లేదండి|ledu|"                                   # Telugu
    r"नहीं|नही|नहीँ|nahi|nahin|"                                  # Hindi
    r"இல்லை|இல்ல|illai|"                                         # Tamil
    r"ಇಲ್ಲ|illa|"                                                # Kannada
    r"नाही|नाय|nahi",                                            # Marathi
    re.IGNORECASE)


@bp.post("/<sid>/apply/answer")
def answer(sid: str):
    """What the family said while a document is being asked for. "I don't have it", in any kiosk
    language, skips to the next document (or the result). Anything else is ignored; the camera keeps watching."""
    session, app, err = _current(sid)
    if err:
        return err
    text = str((request.get_json(silent=True) or {}).get("text", "")).strip()
    lang = session.get("language", "en-IN")
    if not text:
        return jsonify({**_public(app), "skipped": False, "say": "", "audio_b64": None})
    dont = bool(DONT_HAVE.search(text))
    if not dont:
        try:
            dont = apply_service.says_dont_have(text, app["docs"][app["current"]]["label"])
        except Exception as e:
            print(f"[apply] dont-have check failed: {e}", flush=True)
    if not dont:
        return jsonify({**_public(app), "skipped": False, "say": "", "audio_b64": None})
    app["docs"][app["current"]]["status"] = "missing"
    return jsonify({**_advance(sid, app, lang), "accepted": None, "skipped": True})


@bp.get("/<sid>/apply")
def state(sid: str):
    session = _session(sid)
    if not session:
        return jsonify({"error": "session not found"}), 404
    return jsonify(_public(session["apply"]) if session.get("apply") else {})
