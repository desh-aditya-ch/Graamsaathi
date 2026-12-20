"""The five tools the ElevenLabs agent can call. They return plain facts; the agent does the talking.
Eligibility is decided by rules_engine (the same rules as the kiosk), never by the LLM."""
import re
from datetime import datetime, timedelta

import complaints
import routing
import rules_engine
from config import REMINDER_DELAY_SECONDS
from db import call_refs, reminders, schemes as schemes_col

LANGS = ["en-IN", "hi-IN", "te-IN", "ta-IN", "kn-IN", "mr-IN"]

DOC_LABELS = {
    "aadhaar": "Aadhaar card", "bpl_card": "BPL card (white ration card)", "age_proof": "age proof (any card with date of birth)",
    "bank_passbook": "bank passbook", "spouse_death_certificate": "husband's or wife's death certificate",
    "disability_certificate": "disability certificate (SADAREM)", "ration_card": "ration card",
    "mch_card": "mother and child health card", "land_record": "land record (1-B / adangal)",
    "pattadar_passbook": "pattadar passbook", "crop_sowing_certificate": "crop sowing certificate",
    "caste_certificate": "caste certificate", "income_certificate": "income certificate",
    "school_id_card": "school ID card", "residence_proof": "residence proof",
    "shg_passbook": "self-help group passbook", "marriage_invitation": "marriage invitation card",
    "pan_card": "PAN card",
}


def doc_label(doc_id: str) -> str:
    return DOC_LABELS.get(doc_id, doc_id.replace("_", " "))


_BOOL_FACTS = ["household_bpl", "has_ration_card", "has_lpg_connection", "is_farmer", "disability",
               "has_school_children", "is_pregnant_or_nursing", "first_or_second_child", "bank_linked_to_aadhaar",
               "rural_household", "willing_to_do_manual_work", "is_getting_married", "is_shg_member",
               "has_pucca_house", "has_girl_child"]
FACT_PROPS = {
    "state": {"type": "string", "description": "Indian state in English, e.g. Andhra Pradesh, Telangana"},
    "district": {"type": "string"},
    "age": {"type": "integer"},
    "gender": {"type": "string", "enum": ["male", "female", "other"]},
    "marital_status": {"type": "string", "enum": ["single", "married", "widowed", "divorced"]},
    "annual_income": {"type": "integer", "description": "Household income per year in rupees"},
    "caste_category": {"type": "string", "enum": ["SC", "ST", "OBC", "general"]},
    "land_acres": {"type": "number"},
    "disability_pct": {"type": "integer"},
    "children_classes": {"type": "array", "items": {"type": "integer"}},
    "occupation": {"type": "string", "description": "Caller's own main work", "enum": [
        "farmer", "farm_labourer", "daily_wage", "construction_worker", "street_vendor", "artisan", "weaver",
        "fisher", "self_employed", "salaried", "student", "homemaker", "unemployed"]},
    **{k: {"type": "boolean"} for k in _BOOL_FACTS},
}

TOOLS = [
    {
        "name": "find_schemes",
        "description": ("Find government welfare schemes the caller may get. Pass every fact you already know about the "
                        "caller's family; leave out what you do not know. Returns schemes they likely get, schemes to "
                        "confirm at the office, and which facts to ask next to be sure. Call again after new answers."),
        "inputSchema": {"type": "object", "properties": FACT_PROPS, "additionalProperties": False},
    },
    {
        "name": "scheme_details",
        "description": "Who qualifies for one scheme, the documents to carry, where to apply and the monthly benefit.",
        "inputSchema": {"type": "object", "required": ["scheme"], "properties": {
            "scheme": {"type": "string", "description": "Scheme id from find_schemes, or its name (any language)"}}},
    },
    {
        "name": "track_complaint",
        "description": "Status of a complaint ticket (like GRV-AB12CD): which office has it now, the deadline, helpline.",
        "inputSchema": {"type": "object", "required": ["ticket"], "properties": {
            "ticket": {"type": "string", "description": "Ticket number, e.g. GRV-AB12CD"}}},
    },
    {
        "name": "file_complaint",
        "description": ("File a complaint for the caller (pension or payment not received, application pending or "
                        "rejected, someone asked for a bribe, document problem). Read the problem back to the caller "
                        "and get a yes before calling this. Returns the ticket number to tell them."),
        "inputSchema": {"type": "object", "required": ["description"], "properties": {
            "description": {"type": "string", "description": "The caller's problem in their own words"},
            "state": {"type": "string", "description": "Caller's state, if known"},
            "language": {"type": "string", "enum": LANGS, "description": "Language the caller is speaking"}}},
    },
    {
        "name": "schedule_reminder",
        "description": ("Book a reminder phone call to the caller, to remind them to apply for the schemes you told them "
                        "about. Only after you have given them their schemes, asked 'Shall I call you later to remind "
                        "you to apply?' and they said yes. Never ask for their phone number: pass call_ref."),
        "inputSchema": {"type": "object", "required": ["call_ref", "schemes"], "properties": {
            "call_ref": {"type": "string", "description": "The {{call_ref}} value of this call"},
            "schemes": {"type": "array", "items": {"type": "string"}, "maxItems": 4,
                        "description": "Scheme ids or names from find_schemes that they should apply for"},
            "language": {"type": "string", "enum": LANGS, "description": "Language the caller is speaking now"}}},
    },
]


def _all_schemes() -> list:
    return list(schemes_col.find({}, {"_id": 0}))


def _brief(s: dict) -> dict:
    return {"id": s["id"], "name": s["name"], "monthly_benefit_rupees": s.get("benefit_amount_monthly"),
            "documents": [doc_label(d) for d in s.get("documents", [])], "apply_at": s.get("apply_at")}


def find_schemes(args: dict) -> dict:
    facts = {k: v for k, v in args.items() if k in FACT_PROPS and v is not None and v != ""}
    report = rules_engine.evaluate_report(_all_schemes(), facts)
    likely = [r for r in report if r["result"] == "likely"]
    check = [r for r in report if r["result"] == "check_at_office"]
    ask: dict = {}
    for r in likely + check:                 # facts that could still change a result, most schemes first
        for f in r.get("missing", []):
            ask[f] = ask.get(f, 0) + 1
    return {
        "likely": [_brief(r) for r in likely[:5]],
        "confirm_at_office": [{**_brief(r), "unknown_facts": r.get("missing", [])} for r in check[:5]],
        "ask_next": sorted(ask, key=lambda f: -ask[f])[:3],
        "total_monthly_rupees_if_likely": sum(r.get("benefit_amount_monthly") or 0 for r in likely),
        "note": "Final approval is by the government office. Never promise money.",
    }


def _norm(s) -> str:
    return re.sub(r"[^\w]+", " ", str(s or "")).strip().lower()


def scheme_details(args: dict) -> dict:
    q = _norm(args.get("scheme"))
    if not q:
        raise ValueError("scheme is required")
    every = _all_schemes()
    hit = next((s for s in every if _norm(s["id"]) == q), None) or next(
        (s for s in every if any(n and (q in n or n in q) for n in (_norm(s.get(k)) for k in ("name", "name_hi", "name_te")))), None)
    if not hit:
        return {"found": False, "schemes": [{"id": s["id"], "name": s["name"]} for s in every]}
    return {"found": True, **_brief(hit), "who_qualifies": [rules_engine._describe(c) for c in hit.get("conditions", [])],
            "state": hit.get("state", "all"), "source": hit.get("source_url")}


def _ticket_view(g: dict) -> dict:
    rt = routing.status_view(g)
    due = rt.get("due_at")
    return {"ticket": g["ticket"], "status": g.get("status"), "problem": g.get("summary_en"), "scheme": g.get("scheme"),
            "office_now": rt.get("office"), "escalated": rt.get("escalated"), "overdue": rt.get("overdue"),
            "reply_due": due.strftime("%d %B %Y") if isinstance(due, datetime) else due,
            "helpline": rt.get("helpline"), "portal": rt.get("portal"), "related_ticket": g.get("related")}


def track_complaint(args: dict) -> dict:
    t = re.sub(r"[^A-Z0-9]", "", str(args.get("ticket", "")).upper())
    t = "GRV-" + (t[3:] if t.startswith("GRV") else t)
    g = complaints.find(t)
    if not g:
        return {"found": False, "ticket": t, "say": "No complaint with that number. Ask them to read it again, letter by letter."}
    return _ticket_view(g)


def file_complaint(args: dict) -> dict:
    text = str(args.get("description", "")).strip()
    if len(text) < 5:
        raise ValueError("description is required")
    lang = args.get("language") if args.get("language") in LANGS else "en-IN"
    g = complaints.file(text[:2000], language=lang, state=args.get("state") or None)
    return _ticket_view(complaints.find(g["ticket"]))


def _find_scheme(q) -> dict | None:
    q = _norm(q)
    every = _all_schemes()
    return next((s for s in every if _norm(s["id"]) == q), None) or next(
        (s for s in every if any(n and (q in n or n in q) for n in (_norm(s.get(k)) for k in ("name", "name_hi", "name_te")))), None)


def schedule_reminder(args: dict) -> dict:
    ref = call_refs.find_one({"ref": str(args.get("call_ref", "")).strip()})
    if not ref:
        return {"scheduled": False, "say": "Could not book the reminder from this call. Suggest they visit the kiosk."}
    picked = []
    for q in (args.get("schemes") or [])[:4]:
        s = _find_scheme(q)
        if s and s["id"] not in {p["id"] for p in picked}:
            picked.append({"id": s["id"], "name": s["name"], "apply_at": s.get("apply_at"),
                           "documents": [doc_label(d) for d in s.get("documents", [])]})
    if not picked:
        return {"scheduled": False, "say": "Those schemes were not found. Call find_schemes, then try again with their ids."}
    lang = args.get("language") if args.get("language") in LANGS else ref.get("language", "en-IN")
    now = datetime.utcnow()
    reminders.insert_one({"phone": ref["phone"], "language": lang, "name": ref.get("name", ""), "schemes": picked,
                          "source": "phone", "call_ref": ref["ref"], "status": "pending", "tries": 0,
                          "created_at": now, "due_at": now + timedelta(seconds=REMINDER_DELAY_SECONDS)})
    return {"scheduled": True, "schemes": [p["name"] for p in picked],
            "say": "Tell them Gramsaathi will call to remind them to apply. Do not say the exact time."}


HANDLERS = {"find_schemes": find_schemes, "scheme_details": scheme_details,
            "track_complaint": track_complaint, "file_complaint": file_complaint,
            "schedule_reminder": schedule_reminder}
