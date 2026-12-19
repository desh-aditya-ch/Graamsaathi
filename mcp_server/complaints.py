"""File and read complaint tickets. Same ticket format as the backend's services/grievance.py, so tickets
filed on the phone show up on the Gramsaathi dashboard and the /track page like kiosk ones."""
import json, random, string
from datetime import datetime

import anthropic

import routing
from config import ANTHROPIC_KEY, CLAUDE_MODEL
from db import grievances

ISSUE_TYPES = ["payment_not_received", "application_pending", "application_rejected",
               "bribe_demand", "document_problem", "other"]

_PROMPT = """A rural welfare-kiosk visitor said this on the phone (may be in any Indian language):
\"\"\"{text}\"\"\"

Structure it as a grievance. Reply with ONLY this JSON:
{{"scheme": "<scheme name in English or null>",
  "issue_type": "<one of {types}>",
  "months_pending": <integer or null>,
  "summary_en": "<one short English sentence>",
  "bribe_demanded": <true if anyone asked for money/a bribe, else false>}}
If there is a bribe AND another problem, issue_type is the other problem (the bribe gets its own ticket)."""

_client = anthropic.Anthropic(api_key=ANTHROPIC_KEY) if ANTHROPIC_KEY else None


def _ticket() -> str:
    return "GRV-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))


def classify(text: str) -> dict:
    if not _client:
        raise RuntimeError("ANTHROPIC_KEY is not set")
    resp = _client.messages.create(model=CLAUDE_MODEL, max_tokens=300,
                                   messages=[{"role": "user", "content": _PROMPT.format(text=text, types=", ".join(ISSUE_TYPES))}])
    raw = resp.content[0].text.strip()
    try:
        d = json.loads(raw[raw.find("{"):raw.rfind("}") + 1])
    except (ValueError, json.JSONDecodeError):
        d = {}
    if d.get("issue_type") not in ISSUE_TYPES:
        d["issue_type"] = "other"
    if not isinstance(d.get("months_pending"), int):
        d["months_pending"] = None
    d.setdefault("scheme", None)
    d["summary_en"] = d.get("summary_en") or text[:200]
    return d


def file(text: str, language: str = "en-IN", state: str | None = None, pre: dict | None = None) -> dict:
    """New ticket. A bribe mentioned alongside another problem gets its own linked ticket."""
    d = {"scheme": None, "months_pending": None, **(pre or classify(text))}
    bribe = d.pop("bribe_demanded", False)
    now = datetime.utcnow()
    doc = {"ticket": _ticket(), "session_id": None, "channel": "phone", "language": language, "text": text, **d,
           "routing": routing.route(d["issue_type"], state, d.get("scheme")),
           "status": "open", "created_at": now, "updated_at": now}
    grievances.insert_one(doc)
    doc.pop("_id", None)
    if bribe and d["issue_type"] != "bribe_demand" and not pre:
        b = file(text, language, state, pre={"issue_type": "bribe_demand", "scheme": d.get("scheme"),
                                             "summary_en": "Bribe demanded: " + d["summary_en"]})
        doc["related"] = b["ticket"]
        grievances.update_one({"ticket": doc["ticket"]}, {"$set": {"related": b["ticket"]}})
    return doc


def find(ticket: str) -> dict | None:
    g = grievances.find_one({"ticket": ticket}, {"_id": 0})
    if g and not g.get("routing"):          # old tickets: route on first read, like the backend does
        g["routing"] = routing.route(g.get("issue_type", "other"), None, g.get("scheme"))
        grievances.update_one({"ticket": ticket}, {"$set": {"routing": g["routing"]}})
    return g
