"""
Guided application: the visitor names a scheme, Gramsaathi asks for each required document in turn,
reads it with Claude Vision, then explains the mismatches to fix or how to apply.
Claude never decides eligibility here either: it only picks which listed scheme was named,
words the prompts, reads cards and explains. The scheme list comes from the rules engine.
"""
import base64
import json
import re

from services.claude_service import _client, _parse_json, LANG_NAMES, PERSONA, fix_address
from services.ocr_service import _resize_if_needed
from services import doc_checks

MODEL = "claude-sonnet-4-6"

DOC_LABELS = {
    "aadhaar": "Aadhaar card", "bpl_card": "BPL card (white ration card)", "age_proof": "age proof (any card with date of birth)",
    "bank_passbook": "bank passbook", "spouse_death_certificate": "husband's or wife's death certificate",
    "disability_certificate": "disability certificate (SADAREM)", "ration_card": "ration card",
    "mch_card": "mother and child health card", "land_record": "land record (1-B / adangal)",
    "pattadar_passbook": "pattadar passbook", "crop_sowing_certificate": "crop sowing certificate",
    "caste_certificate": "caste certificate", "income_certificate": "income certificate",
    "school_id_card": "school ID card", "residence_proof": "residence proof",
    "shg_passbook": "self-help group passbook", "marriage_invitation": "marriage invitation card",
    "pan_card": "PAN card", "birth_certificate": "child's birth certificate",
}

# These belong to someone else in the family, so their name is not compared with the applicant's.
NOT_APPLICANT = {"spouse_death_certificate", "school_id_card", "marriage_invitation", "birth_certificate"}


def label(doc_id: str) -> str:
    return DOC_LABELS.get(doc_id, doc_id.replace("_", " "))


def _ask(prompt: str, max_tokens: int = 900, content=None) -> dict:
    resp = _client.messages.create(model=MODEL, max_tokens=max_tokens,
                                   messages=[{"role": "user", "content": content or prompt}])
    text = resp.content[0].text.strip()
    # Never log a full ID number (Aadhaar, account): 8+ digits become [number].
    print(f"[apply] {re.sub(r'(?:[0-9X][ -]?){8,}', '[number] ', text[:400])!r}", flush=True)
    data = _parse_json(text)
    # These replies are written without the visitor's gender, so no anna/akka at all (the model guessed it wrong).
    if isinstance(data, dict):           # spoken lines only; never touch names read off a card
        if isinstance(data.get("say"), str):
            data["say"] = fix_address(data["say"])
        if isinstance(data.get("doc_prompts"), dict):
            data["doc_prompts"] = {k: fix_address(v) for k, v in data["doc_prompts"].items()}
        if isinstance(data.get("steps"), list):
            data["steps"] = [fix_address(x) for x in data["steps"]]
    return data


def offer(candidates: list, language: str) -> str:
    """Read out the schemes the family may get and ask which one to apply for."""
    lang_name = LANG_NAMES.get(language, "English")
    names = [c["name"] for c in candidates[:6]]
    from services.translate import to_lang          # names already written in the family's script (cached)
    local = to_lang(names, language)
    names = [local.get(n, n) for n in names]
    script = ("Speak simple Indian English only, no other language. Use exactly these names as given,"
              if lang_name == "English" else
              f"Use exactly these names, written in the {lang_name} script as given; never switch to English letters,")
    prompt = f"""{PERSONA.format(lang_name=lang_name)}
You are Gramsaathi, a kind helper at a village welfare kiosk, speaking {lang_name} aloud.
The rules engine found these schemes the family may get: {json.dumps(names, ensure_ascii=False)}
Say, in simple spoken {lang_name} only, that they may get these. {script}
then ask which one they would like to apply for now. At most 3 short sentences, no lists, no digits.
Return ONLY JSON: {{"say": "..."}}"""
    return _ask(prompt, 400).get("say") or "Which scheme would you like to apply for?"


def pick_scheme(utterance: str, candidates: list, language: str) -> dict:
    """Which of the candidate schemes did the visitor name? Also words the spoken prompt for each document."""
    lang_name = LANG_NAMES.get(language, "English")
    listing = [{"id": c["id"], "name": c["name"], "name_hi": c.get("name_hi") or None,
                "name_te": c.get("name_te") or None,
                "documents": {d: label(d) for d in c.get("documents", [])}} for c in candidates]
    prompt = f"""{PERSONA.format(lang_name=lang_name)}
You are Gramsaathi at a village welfare kiosk. The visitor was asked which scheme to apply for and said:
"{utterance}"

Schemes they may get (only these can be chosen):
{json.dumps(listing, ensure_ascii=False)}

Decide which scheme they mean. They may use a local name, a short name, or describe it ("the old age pension",
"money for farmers", "the first one"). If it is not clear, or they named a scheme not in the list, use null.

Write everything spoken in simple village {lang_name}, polite, without "andi" or "ji".
Return ONLY JSON, writing "understood" first and choosing scheme_id to match it:
{{
  "understood": "<in English: what kind of help they asked for, e.g. 'old age pension', 'free gas connection'>",
  "scheme_id": "<id from the list whose purpose matches 'understood', or null>",
  "say": "<if chosen: one short sentence confirming the scheme and that you will now look at their documents one by one.
           if null: one short sentence asking again which scheme, naming two or three from the list>",
  "doc_prompts": {{"<document id of the chosen scheme>": "<one short sentence asking them to take out that document, naming it the way villagers
                    call it; do not mention the camera or any button (the kiosk adds that)>"}}
}}"""
    data = _ask(prompt)
    ids = {c["id"] for c in candidates}
    if data.get("scheme_id") not in ids:
        data["scheme_id"] = None
    data["doc_prompts"] = data.get("doc_prompts") or {}
    return data


def read_document(image: bytes, doc_id: str, language: str, applicant: str | None = None) -> dict:
    """Read the card shown. Claude only reads; doc_checks decides whether it is the right kind of card.
    The full ID number is checked here and dropped: only its last 4 characters are returned."""
    lang_name = LANG_NAMES.get(language, "English")
    img, media = _resize_if_needed(image)
    kinds = json.dumps(doc_checks.KINDS, ensure_ascii=False)
    who = (f'The visitor\'s own name (from their Aadhaar) is "{applicant}".' if applicant
           else "The visitor's name is not known yet.")
    prompt = f"""A kiosk camera photographed what a visitor is holding up. We asked for their: {label(doc_id)}.
{who}

Look carefully and report what is really in the picture. Do not assume it is the document we asked for.
- kind: which of these it is (any state's version counts; a photocopy or phone photo is fine): {kinds}
  A PAN card (Income Tax Department, 10-character number like ABCDE1234F) is never an Aadhaar card, and so on.
- readable: can the name be read clearly?
- Write every name in English letters, transliterating if printed in another script.

Return ONLY JSON:
{{
  "is_document": true|false (is any card, certificate, passbook or paper document visible at all?),
  "kind": "<one key from the list>",
  "readable": true|false,
  "seen": "<what it actually is, in English, e.g. 'PAN card', 'blank wall', 'blurry card', 'a person's face'>",
  "id_number": "<the main ID / account / card number exactly as printed, X for masked digits, or null>",
  "fields": {{
    "name": "<name of the person this document belongs to (holder / student / deceased / head of family), or null>",
    "dob": "<DD/MM/YYYY or null>",
    "gender": "male|female|other|null",
    "relative_name": "<name after S/O, D/O, W/O, C/O, Father's or Husband's name, or null>",
    "people": [{{"name": "<every other person named on it>", "role": "father|mother|guardian|husband|wife|member|student|deceased|bride|groom|holder"}}],
    "issuer": "<bank, school, department or authority that issued it, or null>",
    "details": "<any other fact that matters for a welfare application, e.g. 'disability 60%', 'BPL', 'land 2.5 acres', 'caste: SC', 'class 7', or null>"
  }},
  "wrong_say": "<one short polite sentence in spoken {lang_name}: say what you see (or that it is blurry / not visible) and ask them to show their {label(doc_id)}, held close, flat and still>",
  "not_owner_say": "<only if the visitor's name is known: one short polite sentence in spoken {lang_name} saying this document is in the name of <the name on it>, not in their name, and asking them to show the {label(doc_id)} in their own name; else empty>",
  "family_say": "<only if the visitor's name is known: one short sentence in spoken {lang_name} saying this document is for <the name on it>, we could not see that name or a parent / spouse name that matches theirs, so the office may ask for a ration card or birth certificate proving the relation; else empty>"
}}"""
    data = _ask(prompt, 900, content=[
        {"type": "image", "source": {"type": "base64", "media_type": media, "data": base64.standard_b64encode(img).decode()}},
        {"type": "text", "text": prompt},
    ])
    raw = data.get("fields") or {}
    fields = {k: v for k, v in raw.items() if v not in (None, "", "null", [])}
    if isinstance(fields.get("people"), list):
        fields["people"] = [p for p in fields["people"] if isinstance(p, dict) and p.get("name")]
        if not fields["people"]:
            fields.pop("people")
    if str(fields.get("gender", "")).lower() not in ("male", "female", "other"):
        fields.pop("gender", None)

    number = data.get("id_number")
    kind = str(data.get("kind") or "other")
    kind = doc_checks.kind_from_number(number) if doc_checks.kind_from_number(number) == "pan_card" else kind
    if kind not in doc_checks.KINDS:
        kind = "other"
    clean = doc_checks.clean_id(number)
    if clean:
        fields["id_last4"] = clean[-4:]
        if kind == "aadhaar":
            fields["aadhaar_last4"] = clean[-4:]   # what the returning-visitor key expects
    right_kind = doc_checks.accepts(doc_id, kind)
    return {
        "ok": right_kind and bool(data.get("readable")) and bool(fields.get("name")),
        "is_document": bool(data.get("is_document", kind != "other")),
        "right_kind": right_kind, "kind": kind, "seen": data.get("seen") or doc_checks.KINDS.get(kind, ""),
        "fields": fields, "id_problem": doc_checks.id_problem(kind, number),
        "retry_say": data.get("wrong_say") or "", "not_owner_say": data.get("not_owner_say") or "",
        "family_say": data.get("family_say") or "",
    }



def says_dont_have(text: str, doc_label: str) -> bool:
    """Did the visitor say they do not have the document? (Used when no simple word like "no" matched.)"""
    resp = _client.messages.create(model=MODEL, max_tokens=10, messages=[{"role": "user", "content":
        f'A welfare kiosk asked a villager to show their {doc_label}. They said (any Indian language): "{text}"\n'
        "Do they clearly say they do not have it, lost it, or want to skip it? If they are unsure, asking to wait, "
        "saying they will show it, or saying something unrelated, answer no. Answer only yes or no."}])
    return resp.content[0].text.strip().lower().startswith("yes")

def explain_outcome(scheme: dict, scanned: dict, missing: list, mismatches: list, language: str) -> dict:
    """Spoken guidance: how to fix each mismatch first, or how and where to apply."""
    lang_name = LANG_NAMES.get(language, "English")
    facts = {
        "scheme": scheme["name"], "apply_at": scheme.get("apply_at"),
        "monthly_benefit_rupees": scheme.get("benefit_amount_monthly"),
        "documents_shown": [label(d) for d in scanned],
        "documents_not_with_them": [label(d) for d in missing],
        "mismatches": [{"between": [label(m["doc1"]), label(m["doc2"])], "field": m["field"],
                        "values": [m.get("value1"), m.get("value2")]} for m in mismatches],
    }
    prompt = f"""{PERSONA.format(lang_name=lang_name)}
You are Gramsaathi, speaking kindly to a rural visitor who may not read. They want to apply for a welfare scheme.
What we found when checking their documents:
{json.dumps(facts, ensure_ascii=False)}

If there are mismatches, they must fix those first, or the application is usually rejected. For each one, say plainly what
does not match and the practical fix, for example:
- name spelt differently on the bank passbook than on Aadhaar: go to the bank branch with the Aadhaar card and ask them to
  correct the name to match Aadhaar (free);
- name or date of birth wrong on Aadhaar: correct it at an Aadhaar Seva Kendra or the post office with a birth certificate
  or school certificate (small fixed fee, never more);
- wrong name on the ration card: ask at the village / ward secretariat or Mee Seva.
For documents they do not have, say where to get each one (Mee Seva / village secretariat / tahsildar office, the bank,
the hospital or ASHA worker for health cards).
Then say how to apply: where to go, which documents to carry (originals and one photocopy each), and that nobody should be
paid to apply.

Return ONLY JSON:
{{
  "status": "fix_first" | "missing_documents" | "ready",
  "say": "<what Gramsaathi says aloud, simple spoken {lang_name}, at most 6 short sentences, no lists, no digits for numbers>",
  "steps": ["<short step in {lang_name}, in order, at most 6 steps>"]
}}"""
    data = _ask(prompt, 1200)
    status = "fix_first" if mismatches else "missing_documents" if missing else "ready"
    return {"status": status, "say": data.get("say") or "", "steps": [str(s) for s in (data.get("steps") or [])][:6]}
