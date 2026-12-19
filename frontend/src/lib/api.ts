// Thin client for the Flask backend (proxied at /api by next.config.ts).

export type Facts = Record<string, string | number | boolean | null>;
export type Integrity = { status: "clean" | "review" | "unknown"; flags: string[] };

export type Slip = {
  family_code: string;
  print_text: string;
  monthly_benefit_total?: number;
  schemes_likely: { name: string; apply_at: string; name_local?: string; apply_at_local?: string; monthly?: number }[];
  schemes_check: { name: string; reason: string; apply_at: string; missing?: string[]; name_local?: string; apply_at_local?: string }[];
  carry_these?: string[];
  fix_first?: string[];
  go_to_offices?: string[];
  integrity_status?: string;
  // Family-language copies and headings for the printed slip (slips made before this change don't have them).
  generated_at?: string;
  language?: string;
  carry_these_local?: string[];
  fix_first_local?: string[];
  applying_for?: string;
  applying_for_local?: string;
  labels?: SlipLabels & SlipLabelsExtra;
};

export type SlipLabels = Record<
  "title" | "subtitle" | "code" | "date" | "may_apply" | "check" | "carry" | "fix" | "go" | "total" | "applying" |
  "col_no" | "col_scheme" | "col_where" | "col_amount" | "tick" | "reminder" | "reminder2", string>;
// keep_code ("keep this slip, tell this code next time") is missing on slips made before it was added.
export type SlipLabelsExtra = { keep_code?: string };

export type ChatReply = {
  reply: string;
  done: boolean;
  facts: Facts;
  audio_b64?: string | null;
  blocked?: boolean;
  integrity?: Integrity;
  grievance?: { ticket: string; issue_type: string; scheme: string; summary_en: string; office?: string; helpline?: string | null; sla_days?: number; related?: string | null };
  slip?: Slip;
};

export type SchemeItem = {
  id: string; name: string; result: string; match_pct: number;
  missing: string[]; unmet: string[]; apply_at: string; benefit_amount_monthly?: number | null;
  documents: string[];
};

// ── Guided application (backend routes/apply.py) ──
export type ApplyDoc = {
  id: string; label: string; prompt: string;
  status: "pending" | "scanned" | "missing";
  extracted?: { name?: string; dob?: string; details?: string }; tries?: number; reused?: boolean;
};
export type Mismatch = { doc1: string; doc2: string; field: string; value1?: string; value2?: string; issue?: string };
export type ApplyResult = {
  status: "fix_first" | "missing_documents" | "ready"; say: string; steps: string[];
  mismatches: Mismatch[]; missing: string[]; apply_at?: string; integrity?: Integrity;
};
export type ApplyState = {
  scheme: { id: string; name: string; apply_at?: string; result: string; benefit_amount_monthly?: number | null };
  docs: ApplyDoc[]; current: number | null; result?: ApplyResult | null;
};
export type ApplyStep = Partial<ApplyState> & {
  say: string; audio_b64?: string | null;
  matched?: boolean;                      // /apply/start
  accepted?: boolean | null; seen?: string; tries?: number;   // /apply/scan, /apply/skip
  // why a scan was refused ("nothing": auto shot with no document made out; "mismatch": the card's gender or age
  // does not fit what the visitor said in the conversation)
  reason?: "wrong_document" | "unreadable" | "not_owner" | "nothing" | "mismatch";
  warning?: string | null;                                    // accepted, but something to fix before applying
  extracted?: { name?: string; dob?: string };
  returning_user?: { returning?: boolean; filled_from_aadhaar?: Facts } | null;
};
export type ApplyOffer = { schemes: SchemeItem[]; say: string; audio_b64?: string | null };

export type Grievance = {
  ticket: string; status: string; issue_type: string; scheme: string;
  summary_en: string; text: string; months_pending?: number | null;
  created_at: string; updated_at: string; note?: string; related?: string | null;
  route?: Route;
};

/** Where a complaint sits now. Each missed deadline moves it one office up the chain. */
export type Route = {
  office: string; level: number; escalated: boolean; overdue: boolean; due_at: string;
  chain: string[]; portal: string; helpline: string | null; sla_days: number;
};

export type Petition = { office: string; en: string; local: string; lang_name: string };

export type LetterDecode = {
  decode: {
    is_welfare_letter: boolean; scheme: string | null; status: "rejected" | "pending" | "approved" | "unclear";
    reason_as_written: string | null; application_number: string | null; explain: string;
    fixable: boolean; steps: string[]; documents_needed: string[];
  };
  ticket: string | null; office?: string; audio_b64?: string | null;
};

export type Unclaimed = {
  monthly_total: number; yearly_total: number; families: number; privacy_note: string;
  areas: { area: string; state: string | null; families: number; monthly: number; grouped?: number }[];
};

export const rupees = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  // no-store: live data, and it skips any redirect the browser cached in the past.
  const r = await fetch(path, { cache: "no-store", ...init });
  let data: unknown = {};
  try { data = await r.json(); } catch { /* empty body */ }
  if (!r.ok) throw new Error((data as { error?: string }).error || `Request failed (${r.status})`);
  return data as T;
}

export const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const LANGUAGES = [
  { code: "te-IN", label: "తెలుగు", en: "Telugu" },
  { code: "hi-IN", label: "हिन्दी", en: "Hindi" },
  { code: "en-IN", label: "English", en: "English" },
  { code: "ta-IN", label: "தமிழ்", en: "Tamil" },
  { code: "kn-IN", label: "ಕನ್ನಡ", en: "Kannada" },
  { code: "mr-IN", label: "मराठी", en: "Marathi" },
] as const;

export const DOC_TYPES = [
  { code: "aadhaar", label: "Aadhaar" },
  { code: "bank_passbook", label: "Bank passbook" },
  { code: "pan_card", label: "PAN card" },
  { code: "ration_card", label: "Ration card" },
] as const;

export const pretty = (s: string) => s.replace(/_/g, " ");

// Names for the document ids used in scheme rules.
export const DOC_LABELS: Record<string, string> = {
  aadhaar: "Aadhaar card", bpl_card: "BPL card", age_proof: "Age proof", bank_passbook: "Bank passbook",
  spouse_death_certificate: "Spouse death certificate", disability_certificate: "Disability certificate",
  ration_card: "Ration card", mch_card: "Mother and child health card", land_record: "Land record",
  pattadar_passbook: "Pattadar passbook", crop_sowing_certificate: "Crop sowing certificate",
  caste_certificate: "Caste certificate", income_certificate: "Income certificate", school_id_card: "School ID card",
  residence_proof: "Residence proof", shg_passbook: "SHG passbook", marriage_invitation: "Marriage invitation",
};

export type DocState = "scanned" | "said" | "missing";

/** How ready a family is for one scheme: scanned cards count, answers like "has ration card" count as "bring it". */
export function docReadiness(docs: string[], scanned: Record<string, unknown>, facts: Facts): { id: string; state: DocState }[] {
  const has = (k: string) => k in scanned;
  return docs.map((id) => {
    if (has(id) || (id === "age_proof" && has("aadhaar"))) return { id, state: "scanned" };
    if ((id === "ration_card" || id === "bpl_card") && (facts.has_ration_card === true || facts.household_bpl === true)) return { id, state: "said" };
    if (id === "bank_passbook" && facts.bank_linked_to_aadhaar === true) return { id, state: "said" };
    return { id, state: "missing" };
  });
}
