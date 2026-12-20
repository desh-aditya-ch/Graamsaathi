"""
HAQ PARCHI slip generator.
Outputs structured slip data (JSON) + a plain-text version for printing.
"""
import random, string
from datetime import datetime


def _family_code() -> str:
    """Short random code — not derived from any identity number."""
    return "MB" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))


# Slip wording in each language. Fixed text, so it prints instantly and always reads the same.
LABELS = {
    "en-IN": dict(title="GRAMSAATHI - HAQ PARCHI", code="Code", may_apply="SCHEMES THAT MAY APPLY:",
                  check="CHECK AT OFFICE:", carry="CARRY THESE DOCUMENTS:", fix="FIX FIRST:", go="GO TO:",
                  per_month="Likely help: Rs {n} a month", applying="Applying for:",
                  reminder="Schemes do not need an agent.", reminder2="Ask at the office before paying anyone.",
                  fix_line="{field} differs between {a} and {b}. Correct it before going to the office."),
    "te-IN": dict(title="గ్రామసాథి - హక్కు పర్చీ", code="కోడ్", may_apply="మీకు రాగల పథకాలు:",
                  check="ఆఫీసులో అడిగి తెలుసుకోండి:", carry="ఈ కాగితాలు తీసుకెళ్ళండి:", fix="ముందు ఇవి సరిచేయించుకోండి:",
                  go="ఇక్కడికి వెళ్ళండి:", per_month="నెలకు దాదాపు ₹{n} సహాయం", applying="దరఖాస్తు:",
                  reminder="పథకాలకు మధ్యవర్తి అవసరం లేదు.", reminder2="ఎవరికైనా డబ్బులు ఇచ్చే ముందు ఆఫీసులో అడగండి.",
                  fix_line="{a} లో, {b} లో {field} వేరువేరుగా ఉంది. ఆఫీసుకు వెళ్ళే ముందు సరిచేయించుకోండి."),
    "hi-IN": dict(title="ग्रामसाथी - हक़ पर्ची", code="कोड", may_apply="ये योजनाएँ मिल सकती हैं:",
                  check="दफ़्तर में पूछकर पक्का करें:", carry="ये काग़ज़ साथ ले जाएँ:", fix="पहले इन्हें ठीक कराएँ:",
                  go="यहाँ जाएँ:", per_month="हर महीने लगभग ₹{n} की मदद", applying="आवेदन:",
                  reminder="योजनाओं के लिए किसी दलाल की ज़रूरत नहीं।", reminder2="किसी को पैसे देने से पहले दफ़्तर में पूछें।",
                  fix_line="{a} और {b} में {field} अलग-अलग है। दफ़्तर जाने से पहले ठीक कराएँ।"),
    "ta-IN": dict(title="கிராமசாத்தி - உரிமைச் சீட்டு", code="குறியீடு", may_apply="உங்களுக்குக் கிடைக்கக்கூடிய திட்டங்கள்:",
                  check="அலுவலகத்தில் கேட்டு உறுதி செய்யுங்கள்:", carry="இந்த ஆவணங்களை எடுத்துச் செல்லுங்கள்:",
                  fix="முதலில் இவற்றைச் சரி செய்யுங்கள்:", go="இங்கே செல்லுங்கள்:", per_month="மாதம் சுமார் ₹{n} உதவி",
                  applying="விண்ணப்பம்:", reminder="திட்டங்களுக்கு இடைத்தரகர் தேவையில்லை.",
                  reminder2="யாருக்கும் பணம் கொடுக்கும் முன் அலுவலகத்தில் கேளுங்கள்.",
                  fix_line="{a}, {b} இரண்டிலும் {field} வேறுபடுகிறது. அலுவலகம் செல்லும் முன் சரி செய்யுங்கள்."),
    "kn-IN": dict(title="ಗ್ರಾಮಸಾಥಿ - ಹಕ್ಕು ಚೀಟಿ", code="ಕೋಡ್", may_apply="ನಿಮಗೆ ಸಿಗಬಹುದಾದ ಯೋಜನೆಗಳು:",
                  check="ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ:", carry="ಈ ದಾಖಲೆಗಳನ್ನು ತೆಗೆದುಕೊಂಡು ಹೋಗಿ:",
                  fix="ಮೊದಲು ಇವುಗಳನ್ನು ಸರಿಪಡಿಸಿಕೊಳ್ಳಿ:", go="ಇಲ್ಲಿಗೆ ಹೋಗಿ:", per_month="ತಿಂಗಳಿಗೆ ಸುಮಾರು ₹{n} ಸಹಾಯ",
                  applying="ಅರ್ಜಿ:", reminder="ಯೋಜನೆಗಳಿಗೆ ದಲ್ಲಾಳಿ ಬೇಕಿಲ್ಲ.", reminder2="ಯಾರಿಗಾದರೂ ಹಣ ಕೊಡುವ ಮೊದಲು ಕಚೇರಿಯಲ್ಲಿ ಕೇಳಿ.",
                  fix_line="{a} ಮತ್ತು {b} ನಲ್ಲಿ {field} ಬೇರೆ ಬೇರೆ ಇದೆ. ಕಚೇರಿಗೆ ಹೋಗುವ ಮೊದಲು ಸರಿಪಡಿಸಿಕೊಳ್ಳಿ."),
    "mr-IN": dict(title="ग्रामसाथी - हक्क पावती", code="कोड", may_apply="तुम्हाला मिळू शकणाऱ्या योजना:",
                  check="कार्यालयात विचारून खात्री करा:", carry="ही कागदपत्रे सोबत न्या:", fix="आधी हे दुरुस्त करून घ्या:",
                  go="इथे जा:", per_month="दर महिन्याला सुमारे ₹{n} मदत", applying="अर्ज:",
                  reminder="योजनांसाठी दलालाची गरज नाही.", reminder2="कोणालाही पैसे देण्याआधी कार्यालयात विचारा.",
                  fix_line="{a} आणि {b} मध्ये {field} वेगवेगळे आहे. कार्यालयात जाण्याआधी दुरुस्त करून घ्या."),
}

# Document names per language (English list below is the default).
DOCS_LOCAL = {
    "te-IN": {"shg_passbook": "డ్వాక్రా సంఘం పాస్‌బుక్", "aadhaar": "ఆధార్ కార్డు", "bpl_card": "తెల్ల (బీపీఎల్) కార్డు", "age_proof": "వయసు రుజువు (పుట్టిన తేదీ పత్రం / బడి పత్రం)",
              "bank_passbook": "బ్యాంకు పాస్‌బుక్ (ఆధార్‌తో కలిపినది)", "spouse_death_certificate": "భర్త / భార్య మరణ పత్రం",
              "disability_certificate": "వికలాంగ పత్రం (80% పైన)", "ration_card": "రేషన్ కార్డు", "mch_card": "తల్లీ బిడ్డ ఆరోగ్య కార్డు",
              "land_record": "భూమి పత్రాలు (పట్టా / పాస్‌బుక్)", "crop_sowing_certificate": "పంట వేసినట్టు పత్రం",
              "caste_certificate": "కుల పత్రం", "income_certificate": "ఆదాయ పత్రం", "school_id_card": "బడి గుర్తింపు కార్డు / బడి పత్రం",
              "residence_proof": "నివాస పత్రం", "birth_certificate": "పాప పుట్టిన తేదీ పత్రం"},
    "hi-IN": {"shg_passbook": "स्वयं सहायता समूह पासबुक", "aadhaar": "आधार कार्ड", "bpl_card": "बीपीएल कार्ड", "age_proof": "उम्र का सबूत (जन्म प्रमाण पत्र / स्कूल प्रमाण पत्र)",
              "bank_passbook": "बैंक पासबुक (आधार से जुड़ी)", "spouse_death_certificate": "पति / पत्नी का मृत्यु प्रमाण पत्र",
              "disability_certificate": "विकलांगता प्रमाण पत्र (80% से ज़्यादा)", "ration_card": "राशन कार्ड", "mch_card": "जच्चा-बच्चा कार्ड",
              "land_record": "ज़मीन के काग़ज़ (पट्टा / खसरा)", "crop_sowing_certificate": "फ़सल बुवाई प्रमाण पत्र",
              "caste_certificate": "जाति प्रमाण पत्र", "income_certificate": "आय प्रमाण पत्र", "school_id_card": "स्कूल पहचान पत्र",
              "residence_proof": "निवास प्रमाण पत्र", "birth_certificate": "बेटी का जन्म प्रमाण पत्र"},
    "ta-IN": {"shg_passbook": "மகளிர் சுய உதவிக் குழு கணக்குப் புத்தகம்", "aadhaar": "ஆதார் அட்டை", "bpl_card": "பிபிஎல் அட்டை", "age_proof": "வயது சான்று (பிறப்புச் சான்றிதழ் / பள்ளிச் சான்றிதழ்)",
              "bank_passbook": "வங்கிக் கணக்குப் புத்தகம் (ஆதாருடன் இணைந்தது)", "spouse_death_certificate": "கணவர் / மனைவி இறப்புச் சான்றிதழ்",
              "disability_certificate": "மாற்றுத்திறன் சான்றிதழ் (80%க்கு மேல்)", "ration_card": "குடும்ப அட்டை", "mch_card": "தாய் சேய் நல அட்டை",
              "land_record": "நிலப் பத்திரம் (பட்டா / சிட்டா)", "crop_sowing_certificate": "பயிர் விதைப்புச் சான்றிதழ்",
              "caste_certificate": "சாதிச் சான்றிதழ்", "income_certificate": "வருமானச் சான்றிதழ்", "school_id_card": "பள்ளி அடையாள அட்டை",
              "residence_proof": "இருப்பிடச் சான்றிதழ்", "birth_certificate": "குழந்தையின் பிறப்புச் சான்றிதழ்"},
    "kn-IN": {"shg_passbook": "ಸ್ವಸಹಾಯ ಸಂಘದ ಪಾಸ್‌ಬುಕ್", "aadhaar": "ಆಧಾರ್ ಕಾರ್ಡ್", "bpl_card": "ಬಿಪಿಎಲ್ ಕಾರ್ಡ್", "age_proof": "ವಯಸ್ಸಿನ ಪುರಾವೆ (ಜನನ ಪ್ರಮಾಣಪತ್ರ / ಶಾಲಾ ಪ್ರಮಾಣಪತ್ರ)",
              "bank_passbook": "ಬ್ಯಾಂಕ್ ಪಾಸ್‌ಬುಕ್ (ಆಧಾರ್‌ಗೆ ಜೋಡಿಸಿದ್ದು)", "spouse_death_certificate": "ಪತಿ / ಪತ್ನಿಯ ಮರಣ ಪ್ರಮಾಣಪತ್ರ",
              "disability_certificate": "ಅಂಗವಿಕಲತೆ ಪ್ರಮಾಣಪತ್ರ (80% ಮೇಲೆ)", "ration_card": "ಪಡಿತರ ಚೀಟಿ", "mch_card": "ತಾಯಿ ಮಗು ಆರೋಗ್ಯ ಕಾರ್ಡ್",
              "land_record": "ಜಮೀನಿನ ದಾಖಲೆ (ಪಹಣಿ)", "crop_sowing_certificate": "ಬೆಳೆ ಬಿತ್ತನೆ ಪ್ರಮಾಣಪತ್ರ",
              "caste_certificate": "ಜಾತಿ ಪ್ರಮಾಣಪತ್ರ", "income_certificate": "ಆದಾಯ ಪ್ರಮಾಣಪತ್ರ", "school_id_card": "ಶಾಲಾ ಗುರುತಿನ ಚೀಟಿ",
              "residence_proof": "ವಾಸಸ್ಥಳ ಪ್ರಮಾಣಪತ್ರ", "birth_certificate": "ಮಗುವಿನ ಜನನ ಪ್ರಮಾಣಪತ್ರ"},
    "mr-IN": {"shg_passbook": "बचत गट पासबुक", "aadhaar": "आधार कार्ड", "bpl_card": "बीपीएल कार्ड", "age_proof": "वयाचा पुरावा (जन्म दाखला / शाळेचा दाखला)",
              "bank_passbook": "बँक पासबुक (आधारशी जोडलेले)", "spouse_death_certificate": "पती / पत्नीचा मृत्यू दाखला",
              "disability_certificate": "अपंगत्व दाखला (80% पेक्षा जास्त)", "ration_card": "रेशन कार्ड", "mch_card": "माता बाल आरोग्य कार्ड",
              "land_record": "जमिनीचा उतारा (सात-बारा)", "crop_sowing_certificate": "पीक पेरणी दाखला",
              "caste_certificate": "जातीचा दाखला", "income_certificate": "उत्पन्नाचा दाखला", "school_id_card": "शाळेचे ओळखपत्र",
              "residence_proof": "रहिवासी दाखला", "birth_certificate": "मुलीचा जन्म दाखला"},
}


for _lang, _extra in {'en-IN': {'col_no': 'No.', 'col_scheme': 'Scheme', 'col_where': 'Where to apply', 'col_amount': 'Per month', 'date': 'Date', 'total': 'Total per month', 'tick': 'Tick each one when you have it', 'subtitle': 'Your welfare rights slip'}, 'te-IN': {'col_no': 'క్ర.సం.', 'col_scheme': 'పథకం', 'col_where': 'ఎక్కడ దరఖాస్తు చేయాలి', 'col_amount': 'నెలకు', 'date': 'తేదీ', 'total': 'మొత్తం నెలకు', 'tick': 'దొరికిన దానికి టిక్ పెట్టండి', 'subtitle': 'మీ హక్కుల చీటీ'}, 'hi-IN': {'col_no': 'क्रम', 'col_scheme': 'योजना', 'col_where': 'कहाँ आवेदन करें', 'col_amount': 'हर महीने', 'date': 'तारीख़', 'total': 'कुल हर महीने', 'tick': 'जो काग़ज़ मिल जाए उस पर निशान लगाएँ', 'subtitle': 'आपके हक़ की पर्ची'}, 'ta-IN': {'col_no': 'எண்', 'col_scheme': 'திட்டம்', 'col_where': 'எங்கே விண்ணப்பிக்க வேண்டும்', 'col_amount': 'மாதம்', 'date': 'தேதி', 'total': 'மொத்தம் மாதம்', 'tick': 'கிடைத்ததற்கு டிக் போடுங்கள்', 'subtitle': 'உங்கள் உரிமைச் சீட்டு'}, 'kn-IN': {'col_no': 'ಕ್ರ.ಸಂ.', 'col_scheme': 'ಯೋಜನೆ', 'col_where': 'ಎಲ್ಲಿ ಅರ್ಜಿ ಹಾಕಬೇಕು', 'col_amount': 'ತಿಂಗಳಿಗೆ', 'date': 'ದಿನಾಂಕ', 'total': 'ಒಟ್ಟು ತಿಂಗಳಿಗೆ', 'tick': 'ಸಿಕ್ಕಿದ್ದಕ್ಕೆ ಟಿಕ್ ಹಾಕಿ', 'subtitle': 'ನಿಮ್ಮ ಹಕ್ಕುಗಳ ಚೀಟಿ'}, 'mr-IN': {'col_no': 'क्र.', 'col_scheme': 'योजना', 'col_where': 'कुठे अर्ज करायचा', 'col_amount': 'दर महिना', 'date': 'तारीख', 'total': 'एकूण दर महिना', 'tick': 'मिळाल्यावर खूण करा', 'subtitle': 'तुमच्या हक्कांची पावती'}}.items():
    LABELS[_lang].update(_extra)

for _lang, _hint in {'en-IN': 'Keep this slip. Tell this code next time to continue.', 'te-IN': 'ఈ చీటీ దాచుకోండి. మళ్ళీ వచ్చినప్పుడు ఈ కోడ్ చెప్పండి.', 'hi-IN': 'यह पर्ची संभालकर रखें। अगली बार यह कोड बताएँ।', 'ta-IN': 'இந்தச் சீட்டை வைத்துக்கொள்ளுங்கள். அடுத்த முறை இந்தக் குறியீட்டைச் சொல்லுங்கள்.', 'kn-IN': 'ಈ ಚೀಟಿ ಇಟ್ಟುಕೊಳ್ಳಿ. ಮುಂದಿನ ಸಲ ಈ ಕೋಡ್ ಹೇಳಿ.', 'mr-IN': 'ही पावती जपून ठेवा. पुढच्या वेळी हा कोड सांगा.'}.items():
    LABELS[_lang]["keep_code"] = _hint


def _L(lang: str) -> dict:
    return LABELS.get(lang, LABELS["en-IN"])


def doc_label(doc: str, lang: str) -> str:
    return DOCS_LOCAL.get(lang, {}).get(doc) or DOCUMENT_LABELS.get(doc, doc)


def fix_lines(mismatches: list, lang: str) -> list:
    """'Name differs between Aadhaar and passbook' lines, in the family's language."""
    if not mismatches:
        return []
    from services.translate import to_lang
    fields = to_lang([str(m.get("field", "name")).replace("_", " ") for m in mismatches], lang)
    return [_L(lang)["fix_line"].format(field=fields[str(m.get("field", "name")).replace("_", " ")],
                                        a=doc_label(m.get("doc1", ""), lang), b=doc_label(m.get("doc2", ""), lang))
            for m in mismatches]


def localize(slip: dict) -> dict:
    """Add the family-language copy of everything printed: name_local / apply_at_local on each scheme,
    *_local lists, then rebuild print_text from them. The English fields stay for the dashboard."""
    lang = slip.get("language", "en-IN")
    from services.translate import to_lang
    tr = to_lang([s["name"] for s in slip["schemes_likely"] + slip["schemes_check"]]
                 + [s.get("apply_at", "") for s in slip["schemes_likely"] + slip["schemes_check"]]
                 + list(slip.get("go_to_offices", [])) + ([slip["applying_for"]] if slip.get("applying_for") else []), lang)
    for s in slip["schemes_likely"] + slip["schemes_check"]:
        s["name_local"] = tr.get(s["name"], s["name"])
        s["apply_at_local"] = tr.get(s.get("apply_at", ""), s.get("apply_at", ""))
    slip["go_to_offices_local"] = [tr.get(o, o) for o in slip.get("go_to_offices", [])]
    slip["carry_these_local"] = [doc_label(d, lang) for d in slip.get("carry_ids", [])] or slip.get("carry_these", [])
    if slip.get("applying_for"):
        slip["applying_for_local"] = tr.get(slip["applying_for"], slip["applying_for"])
    slip["reminder_local"] = _L(lang)["reminder"]
    slip["labels"] = _L(lang)          # headings for the printed slip layout
    slip["print_text"] = _format_print(slip)
    return slip


DOCUMENT_LABELS = {
    "aadhaar":                 "Aadhaar card",
    "birth_certificate":       "Child's birth certificate",
    "bpl_card":                "BPL card",
    "age_proof":               "Age proof (birth certificate / school certificate)",
    "bank_passbook":           "Bank passbook (linked to Aadhaar)",
    "spouse_death_certificate":"Spouse death certificate",
    "disability_certificate":  "Disability certificate (80%+)",
    "ration_card":             "Ration card",
    "mch_card":                "Mother and Child Health card",
    "land_record":             "Land record (patta / khasra)",
    "crop_sowing_certificate": "Crop sowing certificate",
    "caste_certificate":       "Caste certificate",
    "income_certificate":      "Income certificate",
    "school_id_card":          "School ID card / bonafide letter",
    "residence_proof":         "Residence proof",
    "shg_passbook":            "Self-help group (SHG) passbook",
}


def generate(session: dict, scheme_results: list, doc_mismatches: list = None) -> dict:
    """
    Returns the full HAQ PARCHI as a dict, printed in the family's language (session["language"]).
    scheme_results: output of rules_engine.evaluate_all()
    doc_mismatches: list of {"doc1": str, "doc2": str, "field": str, "issue": str}
    """
    lang       = session.get("language", "en-IN")
    likely     = [r for r in scheme_results if r["result"] == "likely"]
    check_list = [r for r in scheme_results if r["result"] == "check_at_office"]

    all_docs = set()
    for r in likely + check_list:
        all_docs.update(r.get("documents", []))
    carry_ids  = sorted(all_docs)
    offices = list({r["apply_at"] for r in likely + check_list if r.get("apply_at")})

    slip = {
        "family_code":    _family_code(),
        "generated_at":   datetime.utcnow().isoformat(),
        "language":       lang,
        "schemes_likely": [
            {"name": r["name"], "apply_at": r["apply_at"], "monthly": r.get("benefit_amount_monthly") or 0} for r in likely
        ],
        "schemes_check":  [
            {"name": r["name"], "reason": r["reason"], "apply_at": r["apply_at"],
             "missing": r.get("missing", []), "match_pct": r.get("match_pct")}
            for r in check_list
        ],
        "monthly_benefit_total": sum(r.get("benefit_amount_monthly") or 0 for r in likely),
        "carry_ids":      carry_ids,
        "carry_these":    [DOCUMENT_LABELS.get(d, d) for d in carry_ids],
        "fix_first":      fix_lines(doc_mismatches or [], "en-IN"),
        "fix_first_local": fix_lines(doc_mismatches or [], lang),
        "go_to_offices":  offices,
        "reminder":       "Schemes do not need an agent. Ask at the office before paying anyone.",
    }
    return localize(slip)


def whatsapp_text(slip: dict) -> str:
    L = _L(slip.get("language", "en-IN"))
    lines = [f"*{L['title']}*", f"{L['code']}: {slip.get('family_code','')}", ""]
    if slip.get("schemes_likely"):
        lines.append(f"*{L['may_apply']}*")
        lines += [f"- {s.get('name_local', s['name'])} -> {s.get('apply_at_local', s['apply_at'])}" for s in slip["schemes_likely"]]
    if slip.get("schemes_check"):
        lines.append(f"*{L['check']}*")
        lines += [f"- {s.get('name_local', s['name'])}" for s in slip["schemes_check"]]
    carry = slip.get("carry_these_local") or slip.get("carry_these")
    if carry:
        lines.append(f"*{L['carry']}* " + ", ".join(carry))
    fix = slip.get("fix_first_local") or slip.get("fix_first")
    if fix:
        lines.append(f"*{L['fix']}*")
        lines += [f"! {x}" for x in fix]
    lines += ["", L["reminder"], L["reminder2"]]
    return "\n".join(lines)


def _format_print(slip: dict) -> str:
    """Text for the printed slip, in the family's language. Long lines wrap on the page (no cutting mid-word)."""
    L = _L(slip.get("language", "en-IN"))
    W = 32
    lines = [L["title"], f"{L['code']}: {slip['family_code']}", L["keep_code"], slip["generated_at"][:10], "=" * W]
    if slip.get("monthly_benefit_total"):
        lines.append(L["per_month"].format(n=f"{slip['monthly_benefit_total']:,}"))
    if slip.get("applying_for"):
        lines.append(f"{L['applying']} {slip.get('applying_for_local', slip['applying_for'])}")

    if slip["schemes_likely"]:
        lines += ["", L["may_apply"]]
        for s in slip["schemes_likely"]:
            lines += [f"* {s.get('name_local', s['name'])}", f"  -> {s.get('apply_at_local', s['apply_at'])}"]

    if slip["schemes_check"]:
        lines += ["", L["check"]]
        for s in slip["schemes_check"]:
            lines += [f"* {s.get('name_local', s['name'])}", f"  -> {s.get('apply_at_local', s['apply_at'])}"]

    carry = slip.get("carry_these_local") or slip.get("carry_these")
    if carry:
        lines += ["", L["carry"]] + [f"- {d}" for d in carry]

    fix = slip.get("fix_first_local") or slip.get("fix_first")
    if fix:
        lines += ["", L["fix"]] + [f"! {f}" for f in fix]

    offices = slip.get("go_to_offices_local") or slip.get("go_to_offices")
    if offices:
        lines += ["", L["go"]] + [f"-> {o}" for o in offices]

    lines += ["=" * W, L["reminder"], L["reminder2"], "=" * W]
    return "\n".join(lines)
