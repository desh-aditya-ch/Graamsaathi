"""
Deterministic document checks. Claude only reads the card; these rules decide:
  * is it the kind of document that was asked for (a PAN card is never an Aadhaar card),
  * does its number have the right shape (Aadhaar: 12 digits + Verhoeff check digit; PAN: AAAAA9999A),
  * does it belong to the applicant, or (for a child's / spouse's document) to someone linked to them.
"""
import re

from services.ocr_service import compare_names, normalize_name  # noqa: F401 (re-exported)

# Document kinds Claude may report. Keys of DOC_LABELS (apply_service) are a subset of these.
KINDS = {
    "aadhaar": "Aadhaar card", "pan_card": "PAN card", "voter_id": "voter ID (EPIC)", "driving_licence": "driving licence",
    "passport": "passport", "bank_passbook": "bank passbook", "ration_card": "ration card (any colour)",
    "bpl_card": "white / BPL ration card", "school_id_card": "school ID card", "birth_certificate": "birth certificate",
    "income_certificate": "income certificate", "caste_certificate": "caste certificate", "death_certificate": "death certificate",
    "disability_certificate": "disability certificate (SADAREM)", "mch_card": "mother and child health card",
    "land_record": "land record (1-B / adangal)", "pattadar_passbook": "pattadar passbook",
    "crop_sowing_certificate": "crop sowing certificate", "shg_passbook": "self-help group passbook",
    "marriage_invitation": "marriage invitation card", "residence_certificate": "residence certificate",
    "other": "something else",
}

# What may stand in for each requested document. Anything not listed accepts only itself.
ACCEPTS = {
    "age_proof": {"aadhaar", "pan_card", "voter_id", "driving_licence", "passport", "birth_certificate", "school_id_card"},
    "bpl_card": {"bpl_card", "ration_card"},
    "ration_card": {"ration_card", "bpl_card"},
    "residence_proof": {"aadhaar", "ration_card", "bpl_card", "voter_id", "driving_licence", "passport", "residence_certificate"},
    "spouse_death_certificate": {"death_certificate"},
    "land_record": {"land_record", "pattadar_passbook"},
}

# Documents of another family member: checked for a family link, not for the applicant's own name.
FAMILY_DOCS = {"school_id_card", "spouse_death_certificate", "marriage_invitation", "birth_certificate"}

# Too common to prove two people are related.
COMMON = {"kumar", "kumari", "devi", "rao", "reddy", "naidu", "sharma", "singh", "babu", "lakshmi", "laxmi", "sri", "shri",
          "sai", "venkata", "md", "mohammed", "mohammad", "mohd", "shaik", "sheikh", "sk", "bai", "ben", "bhai", "prasad",
          "ram", "raju", "begum", "bee", "bi", "khan", "das", "lal", "chand", "nath"}

PAN_RE = re.compile(r"[A-Z]{5}\d{4}[A-Z]")


def accepts(expected: str, kind: str) -> bool:
    return kind in ACCEPTS.get(expected, {expected})


# ── ID numbers ────────────────────────────────────────────────────────────────

_D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
      [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
      [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
      [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
_P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
      [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
      [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]


def verhoeff_ok(num: str) -> bool:
    c = 0
    for i, ch in enumerate(reversed(num)):
        c = _D[c][_P[i % 8][int(ch)]]
    return c == 0


def clean_id(raw) -> str:
    return re.sub(r"[\s\-./]", "", str(raw or "")).upper()


def kind_from_number(raw) -> str | None:
    """The number alone can betray the card: AAAAA9999A is always a PAN."""
    s = clean_id(raw)
    if PAN_RE.fullmatch(s):
        return "pan_card"
    if re.fullmatch(r"\d{12}", s):
        return "aadhaar"
    return None


def id_problem(kind: str, raw) -> str | None:
    """None when fine or not checkable; 'format' when the number cannot be that card's; 'checksum' for a bad Aadhaar."""
    s = clean_id(raw)
    if not s:
        return None
    if kind == "aadhaar":
        if re.fullmatch(r"[X*]{8}\d{4}", s):          # masked Aadhaar: only the last 4 are printed
            return None
        if not re.fullmatch(r"[2-9]\d{11}", s):
            return "format"
        return None if verhoeff_ok(s) else "checksum"
    if kind == "pan_card":
        return None if PAN_RE.fullmatch(s) else "format"
    return None


# ── Names ─────────────────────────────────────────────────────────────────────

def names_of(fields: dict | None) -> list[str]:
    if not fields:
        return []
    out = [fields.get("name")] + [p.get("name") for p in fields.get("people") or [] if isinstance(p, dict)]
    seen, res = set(), []
    for n in out:
        k = normalize_name(n) if n else ""
        if k and k not in seen:
            seen.add(k)
            res.append(n)
    return res


def best_match(a: list[str], b: list[str]) -> dict | None:
    best = None
    for x in a:
        for y in b:
            r = {**compare_names(x, y), "a": x, "b": y}
            if not best or r["score"] > best["score"]:
                best = r
    return best


def owner_check(fields: dict, ref: dict | None) -> tuple[str, dict | None]:
    """Is this the applicant's own document? -> ('ok' | 'similar' | 'different' | 'unknown', best match)."""
    m = best_match(names_of(fields), names_of(ref))
    if not m:
        return "unknown", None
    return m["level"], m


def _surnames(name: str) -> set:
    return {t for t in normalize_name(name).split() if len(t) >= 3 and t not in COMMON}


def family_check(fields: dict, ref_names: list[str]) -> tuple[str, str | None]:
    """Is a child's / spouse's document linked to the applicant? -> ('linked' | 'surname' | 'unlinked' | 'unknown', why)."""
    people = names_of(fields)
    if not people or not ref_names:
        return "unknown", None
    m = best_match(people, ref_names)
    if m and m["level"] == "same":
        return "linked", f"{m['a']} matches {m['b']}"
    for p in people:
        for r in ref_names:
            common = _surnames(p) & _surnames(r)
            if common:
                return "surname", f"family name '{sorted(common)[0]}' shared with {r}"
    return "unlinked", None


def dob_differs(a: dict | None, b: dict | None) -> bool:
    da, db = (a or {}).get("dob"), (b or {}).get("dob")
    norm = lambda d: re.sub(r"[\-.]", "/", str(d).strip())
    return bool(da and db and norm(da) != norm(db))


if __name__ == "__main__":
    assert verhoeff_ok("2363") and not verhoeff_ok("2364")
    assert id_problem("aadhaar", "XXXX XXXX 4321") is None
    assert id_problem("aadhaar", "ABCDE1234F") == "format"
    assert id_problem("aadhaar", "1234 5678 9012") == "format"       # cannot start with 0 or 1
    assert id_problem("aadhaar", "2345 6789 0123") == "checksum"
    assert id_problem("pan_card", "ABCDE1234F") is None
    assert kind_from_number("abcde 1234 f") == "pan_card" and kind_from_number("2345 6789 0124") == "aadhaar"
    assert accepts("aadhaar", "aadhaar") and not accepts("aadhaar", "pan_card") and accepts("age_proof", "pan_card")
    me = {"name": "Kandula Ramesh", "dob": "01/02/1980", "relative_name": "Kandula Ramaiah"}
    assert owner_check({"name": "K. Ramesh"}, me)[0] == "same"
    assert owner_check({"name": "Kandhula Ramesh"}, me)[0] == "same"
    assert owner_check({"name": "Ramesh"}, me)[0] == "similar"
    assert owner_check({"name": "Pothula Suresh"}, me)[0] == "different"
    assert owner_check({"name": "Kandula Lakshmi", "people": [{"name": "Kandula Ramesh", "role": "member"}]}, me)[0] == "same"
    friend = {"name": "Pothula Kiran", "people": [{"name": "Pothula Suresh", "role": "father"}]}
    assert family_check(friend, ["Kandula Ramesh", "Kandula Ramaiah"])[0] == "unlinked"
    child = {"name": "Kandula Anil", "people": [{"name": "K Ramesh", "role": "father"}]}
    assert family_check(child, ["Kandula Ramesh"])[0] == "linked"
    assert family_check({"name": "Kandula Anil"}, ["Kandula Ramesh"])[0] == "surname"
    assert dob_differs({"dob": "01/02/1980"}, {"dob": "01-02-1981"}) and not dob_differs({"dob": "01/02/1980"}, {"dob": "01-02-1980"})
    print("doc_checks ok")
