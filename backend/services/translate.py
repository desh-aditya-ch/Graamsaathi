"""Translate short slip texts (scheme names, office names, field names) into the family's language.

Order of lookup: English needs nothing -> the scheme's own name_hi / name_te in the database -> saved translations
(MongoDB "translations") -> one Claude call for whatever is left, saved for next time. If Claude fails, the
English text is kept, so a slip always prints.
"""
import json
import threading
import unicodedata

from models import db, schemes
from services.claude_service import LANG_NAMES, _client, _parse_json

_cache = db["translations"]

# Unicode block of each language's script. A translation with letters from any other non-Latin script
# (e.g. stray Korean or Chinese characters) is rejected and the English kept.
_SCRIPT = {"te-IN": (0x0C00, 0x0C7F), "hi-IN": (0x0900, 0x097F), "mr-IN": (0x0900, 0x097F),
           "ta-IN": (0x0B80, 0x0BFF), "kn-IN": (0x0C80, 0x0CFF)}


def _clean(text: str, lang: str) -> bool:
    lo, hi = _SCRIPT.get(lang, (0, 0x10FFFF))
    for ch in text:
        if unicodedata.category(ch)[0] in "LM" and ord(ch) > 0x24F and not lo <= ord(ch) <= hi:
            return False
    return True


def to_lang(texts: list, lang: str) -> dict:
    texts = [t for t in dict.fromkeys(texts) if t]
    out = {t: t for t in texts}
    if not texts or lang.startswith("en"):
        return out

    todo = []
    short = lang.split("-")[0]                      # "te-IN" -> "te"
    for t in texts:
        s = schemes.find_one({"name": t}, {"_id": 0, f"name_{short}": 1})
        if s and s.get(f"name_{short}"):
            out[t] = s[f"name_{short}"]
            continue
        c = _cache.find_one({"lang": lang, "text": t}, {"_id": 0, "out": 1})
        if c:
            out[t] = c["out"]
        else:
            todo.append(t)
    if not todo:
        return out

    lang_name = LANG_NAMES.get(lang, "English")
    prompt = f"""Translate each item into plain, everyday village {lang_name}, written in {lang_name}'s own script.
They are government welfare scheme names, office names and document field names printed on a slip for a rural
family who may read only {lang_name}. Keep people's names and official scheme names recognisable (write
"Indira Gandhi", "Ayushman Bharat", "NTR" in {lang_name} script). Use simple words, no English letters.
Return ONLY a JSON object mapping each input string exactly to its translation.

{json.dumps(todo, ensure_ascii=False)}"""
    try:
        resp = _client.messages.create(model="claude-sonnet-4-6", max_tokens=2000,
                                       messages=[{"role": "user", "content": prompt}])
        got = _parse_json(resp.content[0].text)
    except Exception as e:
        print(f"[translate] failed, keeping English: {e}", flush=True)
        return out
    for t in todo:
        v = got.get(t)
        if isinstance(v, str) and v.strip() and _clean(v, lang):
            out[t] = v.strip()
            _cache.update_one({"lang": lang, "text": t}, {"$set": {"out": out[t]}}, upsert=True)
    return out


def warm(langs=("te-IN", "hi-IN", "ta-IN", "kn-IN", "mr-IN")):
    """At startup, translate every scheme name and office once (in the background), so no slip waits on Claude."""
    def run():
        texts = []
        for sc in schemes.find({}, {"_id": 0, "name": 1, "apply_at": 1}):
            texts += [sc.get("name"), sc.get("apply_at")]
        for lang in langs:
            try:
                to_lang(texts, lang)
            except Exception as e:
                print(f"[translate] warm {lang} failed: {e}", flush=True)
        print("[translate] slip names ready in all languages", flush=True)
    threading.Thread(target=run, daemon=True).start()
