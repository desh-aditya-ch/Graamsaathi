"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Camera01Icon, FileUploadIcon, RotateLeft01Icon, ScanIcon, UserCheck01Icon, CheckListIcon, PrinterIcon,
  Mic01Icon, Ticket01Icon, Tick01Icon, ArrowRight01Icon, ShieldUserIcon,
  SentIcon, RepeatIcon, VolumeHighIcon, PauseIcon, PlayIcon, TractorIcon, ElderIcon, WomanIcon, StudentIcon, LaborIcon, WheelchairIcon,
  ThumbsUpIcon, ThumbsDownIcon, Alert02Icon, Location01Icon, Cancel01Icon, IdentityCardIcon, CallIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import SignalOrb from "@/components/SignalOrb";
import ThoughtLine from "@/components/ThoughtLine";
import TextType from "@/components/TextType";
import ElectricBorder from "@/components/ElectricBorder";
import Scanner from "@/components/Scanner";
import HoldButton from "@/components/HoldButton";
import TearTicket from "@/components/TearTicket";
import Counter from "@/components/Counter";
import FoldSend from "@/components/FoldSend";
import SwipeToast from "@/components/SwipeToast";
import DecryptedText from "@/components/DecryptedText";
import { SlipSheet, SlipPrintCopy } from "@/components/kiosk/slip-sheet";
import {
  api, postJson, pretty, docReadiness, LANGUAGES, DOC_TYPES, DOC_LABELS,
  type ChatReply, type Facts, type Integrity, type Slip, type SchemeItem,
  type ApplyOffer, type ApplyState, type ApplyStep,
} from "@/lib/api";
import { toWav16k, playWav, stopAudio, pauseAudio, resumeAudio, onPlayState, type PlayState } from "@/lib/audio";
import { ACCENT, ACCENT_INK, ACCENT_ON, ACCENT_SOFT, ACCENT_TEXT, DANGER, PAPER, useScheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { cameraMayShoot, frameMayShoot, quietForVoice } from "@/lib/scan-gate";

type Phase = "idle" | "listening" | "thinking" | "speaking";
type Msg = { who: "gramsaathi" | "user" | "sys" | "warn"; text: string };
type Toast = { id: number; title: string; description?: string; tone: "info" | "warn" | "good" };
type Reports = { likely: SchemeItem[]; check_at_office: SchemeItem[]; not_eligible: SchemeItem[]; monthly_benefit_total: number };
type L = { en: string; te?: string; hi?: string };

const MAX_REC_MS = 25_000;   // Sarvam STT REST accepts up to 30 s
// One AudioContext, created and resumed on a tap. Browsers (Safari especially) start contexts made
// outside a user gesture "suspended": the analyser then reads pure silence and speech is never detected.
let earCtx: AudioContext | null = null;
const unlockEar = () => { earCtx ??= new AudioContext(); if (earCtx.state === "suspended") earCtx.resume(); };
if (typeof window !== "undefined") window.addEventListener("pointerdown", unlockEar, { capture: true });
// Auto-capture. The kiosk watches a tiny grey copy of the video (64x48, 5 times a second). When the centre of the
// picture shows printed detail (DETAIL_MIN; a blank wall is ~0-0.3, a card ~9) and has stayed still for STILL_TICKS
// samples (frames differ by less than STILL_DIFF, which allows for a hand that shakes a little), the photo is taken
// and read: about 1 second of holding, then 2-4 seconds of reading. A blurry shot is retried quietly while the card is
// still held up. After "wrong card" or "no card", the next shot waits for the picture to change (MOTION_DIFF), so the
// same frame is not sent again and again.
// Which of camera / microphone / voice may act at each moment is decided in lib/scan-gate.ts.
const MOTION_DIFF = 10, STILL_DIFF = 6, STILL_TICKS = 5, TICK_MS = 200, DETAIL_MIN = 2.5;
const BURST = 4, BURST_GAP_MS = 120;
// The green scan button's label in each kiosk language (Gramsaathi tells the family to press it).
const SCAN_WORD: Record<string, string> = {
  "te-IN": "స్కాన్ చేయండి", "hi-IN": "स्कैन करें", "ta-IN": "ஸ்கேன் செய்யுங்கள்",
  "kn-IN": "ಸ್ಕ್ಯಾನ್ ಮಾಡಿ", "mr-IN": "स्कॅन करा",
};   // the photo sent is the sharpest of 4 frames taken over about 0.4 s
const SILENCE_MS = 1_600;    // pause after speech that counts as "finished answering"; lower = snappier, higher = fewer cut-offs
const NO_SPEECH_MS = 15_000; // nobody spoke: close the mic quietly

// Picture answers for people who find it hard to speak to a machine. Sent as a sentence in their language.
const PICKS: { icon: IconSvgElement; label: L; say: L }[] = [
  { icon: TractorIcon, label: { en: "Farmer", te: "రైతు", hi: "किसान" }, say: { en: "I am a farmer", te: "నేను రైతుని", hi: "मैं किसान हूँ" } },
  { icon: ElderIcon, label: { en: "Above 60", te: "60 ఏళ్ళు పైబడి", hi: "60 से ऊपर" }, say: { en: "I am above 60 years old", te: "నాకు 60 ఏళ్ళు పైబడ్డాయి", hi: "मेरी उम्र 60 साल से ज़्यादा है" } },
  { icon: WomanIcon, label: { en: "Widow", te: "వితంతువు", hi: "विधवा" }, say: { en: "I am a widow", te: "నేను వితంతువుని", hi: "मैं विधवा हूँ" } },
  { icon: StudentIcon, label: { en: "Child in school", te: "బడి పిల్లలు", hi: "स्कूल में बच्चे" }, say: { en: "My children go to school", te: "మా పిల్లలు బడికి వెళ్తున్నారు", hi: "मेरे बच्चे स्कूल जाते हैं" } },
  { icon: LaborIcon, label: { en: "Daily wage", te: "కూలి పని", hi: "मज़दूरी" }, say: { en: "I do daily wage work", te: "నేను కూలి పని చేస్తాను", hi: "मैं दिहाड़ी मज़दूरी करता हूँ" } },
  { icon: WheelchairIcon, label: { en: "Disability", te: "వైకల్యం", hi: "विकलांगता" }, say: { en: "Someone in my family has a disability", te: "మా ఇంట్లో ఒకరికి వైకల్యం ఉంది", hi: "मेरे परिवार में किसी को विकलांगता है" } },
  { icon: ThumbsUpIcon, label: { en: "Yes", te: "అవును", hi: "हाँ" }, say: { en: "Yes", te: "అవును", hi: "हाँ" } },
  { icon: ThumbsDownIcon, label: { en: "No", te: "లేదు", hi: "नहीं" }, say: { en: "No", te: "లేదు", hi: "नहीं" } },
];
const tr = (l: L, lang: string) => (lang.startsWith("te") ? l.te : lang.startsWith("hi") ? l.hi : undefined) ?? l.en;

const Icon = ({ icon, size = 18, className }: { icon: IconSvgElement; size?: number; className?: string }) =>
  <HugeiconsIcon icon={icon} size={size} strokeWidth={1.7} className={className} />;

const panel = "rounded-3xl border border-border bg-card";

export function Kiosk() {
  const scheme = useScheme();
  const accent = ACCENT[scheme];
  const reduce = useReducedMotion();
  const [view, setView] = useState<"welcome" | "talk" | "apply" | "docs" | "slip">("welcome");
  const [apStage, setApStage] = useState<"choose" | "scan" | "result">("choose");
  const [offer, setOffer] = useState<ApplyOffer | null>(null);
  const [app, setApp] = useState<ApplyState | null>(null);
  const [autoShot, setAutoShot] = useState(false);   // scanning is by the green button; auto-capture is optional
  const [hold, setHold] = useState(0);
  const [lang, setLang] = useState("te-IN");
  const [sid, setSid] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [facts, setFacts] = useState<Facts>({});
  const [integ, setInteg] = useState<Integrity>({ status: "unknown", flags: [] });
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [docType, setDocType] = useState<string>("aadhaar");
  const [docs, setDocs] = useState<Record<string, { name?: string; dob?: string }>>({});
  const [live, setLive] = useState<boolean | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [checkingLive, setCheckingLive] = useState(false);
  const [slip, setSlip] = useState<Slip | null>(null);
  const [reports, setReports] = useState<Reports | null>(null);
  const [matcherOpen, setMatcherOpen] = useState(false);
  const [qr, setQr] = useState<{ png: string; link: string; sent: boolean } | null>(null);
  const [phone, setPhone] = useState("");
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resume, setResume] = useState({ by: "code" as "code" | "aadhaar", code: "", last4: "", dob: "" });
  const [toast, setToast] = useState<Toast | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [spoken, setSpoken] = useState<string | null>(null);
  // "Shall Gramsaathi call you to remind you to apply?" asked when the slip is shown.
  const [remind, setRemind] = useState<{ phase: "asking" | "yes" | "no"; needsPhone: boolean; phoneLast4?: string } | null>(null);
  const [earState, setEarState] = useState<"off" | "waiting" | "hearing">("off");
  const [handsFree, setHandsFree] = useState(true);
  const [quiet, setQuiet] = useState(false);
  const [listenTick, setListenTick] = useState(0);
  const [playState, setPlayState] = useState<PlayState>("stopped");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ear = useRef<{ stop: (send: boolean) => void } | null>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const wantListen = useRef(false);
  const emptyTries = useRef(0);
  const logRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastAudio = useRef<string | null>(null);
  const needChange = useRef(false);   // after a card was not recognised, wait for the picture to change
  const shotFrame = useRef<Float32Array | null>(null);   // tiny copy of the last auto photo, to tell if the picture changed

  const say = (who: Msg["who"], text: string) => setMsgs((m) => [...m, { who, text }]);
  const notify = (title: string, description?: string, tone: Toast["tone"] = "info") =>
    setToast({ id: Date.now(), title, description, tone });

  useEffect(() => onPlayState(setPlayState), []);
  useEffect(() => { logRef.current?.scrollTo({ top: 1e9, behavior: "smooth" }); }, [msgs]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); ear.current?.stop(false); }, []);

  // Runs one backend step with the orb and thought line showing progress.
  const run = useCallback(async (first: string, fn: (step: (s: string) => void) => Promise<void>) => {
    setBusy(true); setPhase("thinking"); setSteps([first]);
    try { await fn((s) => setSteps((x) => [...x, s])); }
    catch (e) { say("warn", (e as Error).message); notify("Something went wrong", (e as Error).message, "warn"); setPhase("idle"); }
    finally { setBusy(false); }
  }, []);

  const armListen = () => { wantListen.current = true; setListenTick((n) => n + 1); };
  // Gramsaathi speaking closes the microphone (it would hear the kiosk's own voice); it reopens when the voice ends.
  // `after` runs when the voice ends (instead of reopening the mic), e.g. to ask the next question.
  const play = (audio?: string | null, after?: () => void) => { ear.current?.stop(false); setPhase("speaking"); playWav(audio, () => { setPhase("idle"); if (after) after(); else armListen(); }); };
  const speak = (text: string, audio?: string | null, after?: () => void) => { say("gramsaathi", text); lastAudio.current = audio ?? null; play(audio, after); };
  const repeat = () => { stopListening(false); stopAudio(); if (lastAudio.current) play(lastAudio.current); };

  // ── session ─────────────────────────────────────────────────────────────
  const begin = (d: { session_id: string; question: string; audio_b64?: string | null; prior_facts?: Facts }, note?: string, history: Msg[] = []) => {
    setSid(d.session_id); setMsgs(history); setFacts(d.prior_facts ?? {}); setDocs({}); setLive(null);
    setSlip(null); setReports(null); setSpoken(null); setQr(null); setInteg({ status: "clean", flags: [] }); setRemind(null);
    setOffer(null); setApp(null); setApStage("choose"); needChange.current = false;
    if (note) say("sys", note);
    setView("talk");
    speak(d.question, d.audio_b64);
  };

  const start = (language = lang) => run("Opening a new session", async (step) => {
    const d = await api<{ session_id: string; question: string; audio_b64?: string }>("/api/sessions/start", postJson({ language }));
    step("Gramsaathi is greeting the family");
    begin(d);
  });

  const doResume = () => run("Looking up the previous visit", async () => {
    const body = resume.by === "code"
      ? { family_code: resume.code.trim(), language: lang }
      : { aadhaar_last4: resume.last4.trim(), dob: resume.dob.trim(), language: lang };
    const d = await api<{ session_id: string; question: string; audio_b64?: string; prior_facts: Facts; last_visit?: string;
      previous_family_code?: string; history?: { role: "user" | "assistant"; content: string }[] }>("/api/sessions/resume", postJson(body));
    setResumeOpen(false);
    // The earlier visit's questions and answers stay on screen above today's, under a divider.
    const old: Msg[] = (d.history ?? []).map((m) => ({ who: m.role === "user" ? "user" : "gramsaathi", text: m.content }));
    const visit = `${d.last_visit?.slice(0, 10).split("-").reverse().join("/") ?? "earlier"}${d.previous_family_code ? `, code ${d.previous_family_code}` : ""}`;
    begin(d, `Welcome back. Above: the visit of ${visit}. Earlier answers restored.`,
      old.length ? [{ who: "sys", text: `Previous visit (${visit})` }, ...old] : []);
    notify("Returning family", `${Object.keys(d.prior_facts).length} answers restored`, "good");
  });

  const send = async (text: string, step: (s: string) => void) => {
    say("user", text);
    step("Checking the answer against every scheme");
    const d = await api<ChatReply>(`/api/sessions/${sid}/chat`, postJson({ text }));
    step("Preparing the next question");
    setFacts(d.facts); if (d.integrity) setInteg(d.integrity);
    if (d.blocked) notify("Blocked", "That sounded like an attempt to manipulate the assistant.", "warn");
    if (d.grievance) {
      const g = d.grievance;
      notify(`Complaint filed: ${g.ticket}`, `Sent to ${g.office ?? "the office"}${g.sla_days ? `, ${g.sla_days} days to act` : ""}${g.related ? `. Bribe report: ${g.related} to the ACB` : ""}`, "good");
    }
    if (d.reply) speak(d.reply, d.audio_b64);
    if (d.slip) { setSlip(d.slip); await offerSchemes(step); }
  };

  // Reminder call: ask once the plan is on screen; the answer comes by voice or the Yes / No buttons.
  type RemindReply = { answer: "yes" | "no" | null; say: string; audio?: string | null; needs_phone?: boolean;
    scheduled?: boolean; phone_last4?: string; available?: boolean; already?: string | null };
  const askReminder = async () => {
    try {
      const d = await api<RemindReply>(`/api/sessions/${sid}/reminder/ask`, { method: "POST" });
      if (!d.available || d.already) return;
      setRemind({ phase: "asking", needsPhone: !!d.needs_phone });
      speak(d.say, d.audio);
    } catch { /* calls not set up: no question */ }
  };
  const remindAnswer = async (body: { answer?: "yes" | "no"; text?: string }) => {
    const d = await api<RemindReply>(`/api/sessions/${sid}/reminder`,
      postJson({ ...body, phone: phone.trim() || undefined }));
    if (d.answer === "yes" && d.scheduled) setRemind({ phase: "yes", needsPhone: false, phoneLast4: d.phone_last4 });
    else if (d.answer === "yes" && d.needs_phone) setRemind({ phase: "asking", needsPhone: true });
    else if (d.answer === "no") setRemind({ phase: "no", needsPhone: false });
    if (d.say) speak(d.say, d.audio);
  };
  const remindCard = remind && (
    <div className="w-full rounded-2xl border border-border bg-muted/50 p-4" aria-live="polite">
                    {remind.phase === "asking" ? (<>
                      <p className="font-medium">Shall Gramsaathi call you later to remind you to apply?</p>
                      {remind.needsPhone && (
                        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile number" inputMode="tel"
                          aria-label="Mobile number for the reminder call" className="mt-3 h-11 rounded-full px-4" />
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Button className="h-11 rounded-full bg-green-600 text-white hover:bg-green-700" disabled={busy}
                          onClick={() => run("Booking the reminder call", () => remindAnswer({ answer: "yes" }))}>Yes, call me</Button>
                        <Button variant="outline" className="h-11 rounded-full" disabled={busy}
                          onClick={() => run("Noting your answer", () => remindAnswer({ answer: "no" }))}>No, thanks</Button>
                      </div>
                    </>) : remind.phase === "yes" ? (
                      <p className="flex items-center gap-2 font-medium"><Icon icon={CallIcon} size={18} />
                        Reminder call booked{remind.phoneLast4 ? ` to the number ending ${remind.phoneLast4}` : ""}.</p>
                    ) : <p className="text-sm text-muted-foreground">No reminder call.</p>}
                  </div>
  );
  // ── guided application: name a scheme -> each document in turn -> fix or apply ──
  const offerSchemes = async (step: (s: string) => void) => {
    step("Listing the schemes the family may get");
    loadReports();
    const o = await api<ApplyOffer>(`/api/sessions/${sid}/apply/offer`, postJson({}));
    setOffer(o); setApp(null); setApStage("choose"); setView("apply"); setPhase("idle");
    if (o.schemes.length) speak(o.say, o.audio_b64);
    else say("sys", "No scheme matches yet. The slip lists what to check at the office.");
  };
  const toApply = () => {
    if (offer && view !== "apply") { setView("apply"); return; }
    run("Closing the questions", async (step) => {
      stopListening(false);
      if (!slip) setSlip((await api<{ slip: Slip }>(`/api/sessions/${sid}/end`, { method: "POST" })).slip);
      await offerSchemes(step);
    });
  };
  const applyStep = (d: ApplyStep) => {
    if (d.scheme) setApp({ scheme: d.scheme, docs: d.docs ?? [], current: d.current ?? null, result: d.result });
    if (d.result) { setApStage("result"); if (d.result.integrity) setInteg(d.result.integrity); }
    else if (d.scheme) { setApStage("scan"); wantListen.current = false; cameraOn(); }
    setPhase("idle");
    // The application is done: after its result is spoken, ask about the reminder call.
    speak(d.say, d.audio_b64, d.result ? () => { askReminder(); } : undefined);
  };
  const startApply = async (body: { text?: string; scheme_id?: string }, step: (s: string) => void) => {
    if (body.text) say("user", body.text);
    step("Finding that scheme and its documents");
    const d = await api<ApplyStep>(`/api/sessions/${sid}/apply/start`, postJson(body));
    if (d.matched === false) { setPhase("idle"); speak(d.say, d.audio_b64); return; }
    applyStep(d);
  };
  const chooseScheme = (id: string) => { stopListening(false); stopAudio(); run("Opening the application", (step) => startApply({ scheme_id: id }, step)); };
  const captureDoc = (blob: Blob, auto = false) => run(`Reading the ${app?.docs[app.current ?? 0]?.label ?? "document"}`, async (step) => {
    if (!auto) stopAudio();
    stopListening(false);
    setScanning(true);
    try {
      const fd = new FormData(); fd.append("image", blob, "doc.jpg"); if (auto) fd.append("auto", "1");
      const d = await api<ApplyStep>(`/api/sessions/${sid}/apply/scan`, { method: "POST", body: fd });
      // After any photo the camera waits for the picture to change before the next one: a card that was not
      // recognised has to be moved or held closer, and a card that was read has to be swapped for the next one
      // (else the Aadhaar still held up would be read again as the "wrong" ration card).
      needChange.current = auto || d.accepted === false;
      step(d.accepted ? "Read. Moving to the next document" : "That was not the right card");
      if (d.accepted && d.extracted) {
        const doc = app?.docs[app.current ?? 0];
        if (doc) setDocs((x) => ({ ...x, [doc.id]: d.extracted! }));
        say("sys", `${doc?.label ?? "Document"} read: ${d.extracted.name ?? "name not found"}${d.extracted.dob ? `, born ${d.extracted.dob}` : ""}`);
        if (d.warning) { say("warn", d.warning); notify("Check before applying", d.warning, "warn"); }
        else if (d.returning_user?.returning) notify("Returning family", "Earlier answers restored from the last visit.", "good");
      } else if (d.accepted === false) {
        const title = d.reason === "not_owner" ? "Not in the visitor's name" : d.reason === "unreadable" ? "Could not read it"
          : d.reason === "nothing" ? "Document not recognised"
          : d.reason === "mismatch" ? "Does not match the answers" : "Wrong document";
        say("warn", `${title}: ${d.seen ?? ""}`);
        notify(title, d.seen ? `Camera saw: ${d.seen}` : undefined, "warn");
      }
      applyStep(d);
    } finally { setScanning(false); }
  });
  const skipDoc = () => run("Marking it as not with them", async () => {
    stopAudio(); stopListening(false);
    applyStep(await api<ApplyStep>(`/api/sessions/${sid}/apply/skip`, postJson({})));
  });
  // Spoken while a document is asked for: "I don't have it" in their language skips it; anything else is ignored.
  const docAnswer = async (text: string, step: (s: string) => void) => {
    say("user", text);
    step("Understanding the answer");
    const d = await api<ApplyStep & { skipped?: boolean }>(`/api/sessions/${sid}/apply/answer`, postJson({ text }));
    if (d.skipped) { say("sys", "Not with them. Moving on."); applyStep(d); return; }
    setPhase("idle"); armListen();
  };
  const shootNow = async () => { if (await cameraOn()) captureDoc(await grabSharpest(1280, 0.85)); };

  // Where a spoken or typed answer goes. The mic closes whenever the screen changes, so the one captured at start is right.
  const onAnswer = (text: string, step: (s: string) => void) =>
    remind?.phase === "asking" ? remindAnswer({ text })
    : view !== "apply" ? send(text, step) : apStage === "scan" ? docAnswer(text, step) : startApply({ text }, step);
  const canListen = !!sid && ((view === "talk" && !slip) || (view === "apply" && apStage === "choose" && !!offer?.schemes.length)
    || (view === "apply" && apStage === "scan" && app?.current != null)
    || (remind?.phase === "asking" && !remind.needsPhone));
  const sendText = (text: string) => { stopListening(false); if (text.trim() && canListen && !busy) run("Reading the answer", (step) => onAnswer(text.trim(), step)); };

  // ── microphone: hands-free turn taking ──────────────────────────────────
  // After Gramsaathi finishes speaking, the mic opens by itself. Nothing is sent until the person actually speaks;
  // once they have spoken and then pause for SILENCE_MS, the answer is sent. No speech for NO_SPEECH_MS: close quietly.
  const startListening = async () => {
    if (!canListen || busy || ear.current) return;
    stopAudio();
    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { notify("Microphone blocked", `${(e as Error).message}. Allow it in the browser, on http://localhost.`, "warn"); setHandsFree(false); return; }

    unlockEar(); const ctx = earCtx!;
    if (ctx.state !== "running") await ctx.resume().catch(() => {});
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    const source = ctx.createMediaStreamSource(mic); source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const rec = new MediaRecorder(mic); const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

    let t0 = -1, heard = false, shouldSend = false, loudFrames = 0, lastVoice = 0, floor = 0.008, raf = 0;
    const done = (sendIt: boolean) => {
      if (ear.current !== handle) return;
      ear.current = null; shouldSend = sendIt && heard;
      cancelAnimationFrame(raf);
      if (rec.state === "recording") rec.stop();
    };
    const handle = { stop: done };
    rec.onstop = () => {
      mic.getTracks().forEach((t) => t.stop()); source.disconnect();
      levelRef.current?.style.setProperty("--lvl", "0");
      setEarState("off"); setPhase((p) => (p === "listening" ? "idle" : p));
      if (!heard) { setQuiet(true); return; }   // nobody spoke: stay calm, send nothing
      if (!shouldSend) return;                   // cancelled (picture tapped, screen changed)
      run("Listening to what was said", async (step) => {
        const wav = await toWav16k(new Blob(chunks, { type: rec.mimeType }));
        const fd = new FormData(); fd.append("audio", wav, "speech.wav"); fd.append("language", lang);
        step("Turning speech into text");
        const t = await api<{ text: string }>("/api/sessions/transcribe", { method: "POST", body: fd });
        if (!t.text) { say("sys", "Didn't catch that. Please say it again."); setPhase("idle"); if (++emptyTries.current <= 2) armListen(); return; }
        emptyTries.current = 0;
        await onAnswer(t.text, step);
      });
    };
    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length), now = performance.now();
      if (t0 < 0) t0 = now;
      const threshold = Math.max(0.01, floor * 2.5);
      if (rms > threshold) {
        lastVoice = now;
        if (++loudFrames > 5 && !heard) { heard = true; setEarState("hearing"); }   // ~80 ms of voice, not a click
      } else {
        loudFrames = 0;
        floor = floor * 0.97 + rms * 0.03;                                            // track room noise
      }
      levelRef.current?.style.setProperty("--lvl", Math.min(1, rms / 0.12).toFixed(2));
      if (heard && now - lastVoice > SILENCE_MS) return done(true);
      if (!heard && now - t0 > NO_SPEECH_MS) return done(false);
      if (now - t0 > MAX_REC_MS) return done(true);
      raf = requestAnimationFrame(tick);
    };
    ear.current = handle;
    rec.start(); setQuiet(false); setEarState("waiting"); setPhase("listening");
    raf = requestAnimationFrame(tick);
  };
  const stopListening = (sendIt: boolean) => ear.current?.stop(sendIt);

  // ── camera ──────────────────────────────────────────────────────────────
  const cameraOn = async () => {
    // Reuse the open camera, unless its picture has stopped (unplugged, or closed by the browser): then open it again.
    if (streamRef.current?.getVideoTracks().some((t) => t.readyState === "live")) return true;
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } });
      streamRef.current = s;
      if (videoRef.current) { videoRef.current.srcObject = s; await videoRef.current.play(); }
      setCamOn(true); return true;
    } catch (e) { notify("Camera unavailable", `${(e as Error).message}. Upload a photo instead.`, "warn"); return false; }
  };
  const grab = (maxW: number, q: number) => new Promise<Blob>((resolve) => {
    const v = videoRef.current!; const k = Math.min(1, maxW / v.videoWidth);
    const c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((b) => resolve(b!), "image/jpeg", q);
  });
  // A hand is never perfectly still: take BURST frames BURST_GAP_MS apart and send the sharpest, so a small
  // movement at the moment of the photo does not give a blurry card. Sharpness = how strongly neighbouring
  // pixels differ (edges of printed letters) in the middle of the picture; motion blur smears those edges.
  const grabSharpest = async (maxW: number, q: number) => {
    const v = videoRef.current!; const k = Math.min(1, maxW / v.videoWidth);
    const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
    const probe = document.createElement("canvas"); probe.width = 320; probe.height = Math.round(320 * h / w);
    const pg = probe.getContext("2d", { willReadFrequently: true })!;
    const sharpness = (c: HTMLCanvasElement) => {
      pg.drawImage(c, 0, 0, probe.width, probe.height);
      const { data } = pg.getImageData(0, 0, probe.width, probe.height), W = probe.width, H = probe.height;
      let sum = 0, n = 0;
      for (let y = Math.round(H * 0.2); y < H * 0.8; y++) for (let x = Math.round(W * 0.15); x < W * 0.85; x++) {
        const i = (y * W + x) * 4, g = (j: number) => data[j] + data[j + 1] + data[j + 2];
        const lap = 4 * g(i) - g(i - 4) - g(i + 4) - g(i - W * 4) - g(i + W * 4);
        sum += lap * lap; n++;
      }
      return sum / n;
    };
    let best: HTMLCanvasElement | null = null, bestScore = -1;
    for (let i = 0; i < BURST; i++) {
      if (i) await new Promise((r) => setTimeout(r, BURST_GAP_MS));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(v, 0, 0, w, h);
      const score = sharpness(c);
      if (score > bestScore) { best = c; bestScore = score; }
    }
    return new Promise<Blob>((resolve) => best!.toBlob((b) => resolve(b!), "image/jpeg", q));
  };

  const scanBlob = (blob: Blob) => run(`Reading the ${pretty(docType)}`, async (step) => {
    setScanning(true);
    try {
      const fd = new FormData(); fd.append("doc_type", docType); fd.append("image", blob, "doc.jpg");
      const d = await api<{
        extracted: { name?: string; dob?: string }; mismatches: { field: string; issue?: string }[];
        returning_user?: { returning?: boolean; filled_from_aadhaar?: Facts } | null; integrity: Integrity;
      }>(`/api/documents/${sid}/scan`, { method: "POST", body: fd });
      step("Comparing name and date of birth across documents");
      setDocs((x) => ({ ...x, [docType]: d.extracted })); setInteg(d.integrity);
      say("sys", `${pretty(docType)} read: ${d.extracted.name ?? "name not found"}${d.extracted.dob ? `, born ${d.extracted.dob}` : ""}`);
      d.mismatches.forEach((m) => notify(`Mismatch: ${m.field}`, m.issue, "warn"));
      if (d.returning_user?.returning) notify("Returning family", "Earlier answers restored from the last visit.", "good");
      else if (d.returning_user?.filled_from_aadhaar && Object.keys(d.returning_user.filled_from_aadhaar).length)
        notify("Filled from Aadhaar", Object.entries(d.returning_user.filled_from_aadhaar).map(([k, v]) => `${pretty(k)}: ${v}`).join(", "), "good");
      setFacts((await api<{ facts: Facts }>(`/api/sessions/${sid}`)).facts);
      setPhase("idle");
    } finally { setScanning(false); }
  });

  const scanCamera = async () => { if (sid && (await cameraOn())) scanBlob(await grabSharpest(1600, 0.9)); };

  const liveness = async () => {
    if (!sid || !(await cameraOn())) return;
    run("Look at the camera", async (step) => {
      setCheckingLive(true);
      try {
        const fd = new FormData();
        for (let i = 0; i < 3; i++) { fd.append("frames", await grab(640, 0.85), `f${i}.jpg`); if (i < 2) await new Promise((r) => setTimeout(r, 500)); }
        step("Checking for one real, moving person");
        const d = await api<{ live: boolean; reason: string; integrity: Integrity }>(`/api/sessions/${sid}/liveness`, { method: "POST", body: fd });
        setLive(d.live); setInteg(d.integrity);
        notify(d.live ? "Live person confirmed" : "Not a live person", d.reason, d.live ? "good" : "warn");
        setPhase("idle");
      } finally { setCheckingLive(false); }
    });
  };

  // ── results ─────────────────────────────────────────────────────────────
  const loadReports = () => api<Reports>(`/api/sessions/${sid}/schemes`).then(setReports).catch(() => {});
  const finish = () => run("Preparing the Haq Parchi", async (step) => {
    const d = await api<{ slip: Slip }>(`/api/sessions/${sid}/end`, { method: "POST" });
    step("Checking which documents are ready");
    setReports(await api<Reports>(`/api/sessions/${sid}/schemes`));
    setSlip(d.slip); setPhase("idle"); setView("slip");
    askReminder();
  });
  const showSchemes = () => run("Matching every scheme", async () => {
    setReports(await api<Reports>(`/api/sessions/${sid}/schemes`)); setMatcherOpen(true); setPhase("idle");
  });
  const sendWhatsApp = async () => {
    const d = await api<{ sent: boolean; wa_link: string; wa_link_to_phone?: string; qr_png_b64: string }>(
      `/api/sessions/${sid}/whatsapp`, postJson(phone.trim() ? { phone: phone.trim() } : {}));
    setQr({ png: d.qr_png_b64, link: d.wa_link_to_phone ?? d.wa_link, sent: d.sent });
  };

  // ── derived ─────────────────────────────────────────────────────────────
  const factCount = Object.values(facts).filter((v) => v !== null && v !== "").length;
  const lastGramsaathi = [...msgs].reverse().find((m) => m.who === "gramsaathi")?.text;

  // Open the mic once Gramsaathi has finished speaking (and the kiosk is free); close it when leaving the Talk screen.
  useEffect(() => {
    if (!wantListen.current || !handsFree || !canListen || busy || quietForVoice({ voice: playState })) return;
    wantListen.current = false;
    startListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listenTick, busy, view, handsFree, apStage, playState]);
  useEffect(() => { if (!canListen) ear.current?.stop(false); }, [canListen]);

  // Auto-capture (see the constants at the top): a card held still in view is photographed and read by itself.
  // It keeps watching while Gramsaathi speaks, so the family can hold the card up straight away.
  const curDoc = app?.current ?? null;
  useEffect(() => {
    const situation = { scanning: view === "apply" && apStage === "scan" && curDoc !== null, cameraOn: camOn,
      autoCapture: autoShot, busy, voice: playState, ear: earState, needChange: false };
    if (!cameraMayShoot(situation)) return;
    const c = document.createElement("canvas"); c.width = 64; c.height = 48;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    const sample = () => {
      const v = videoRef.current; if (!v || !v.videoWidth) return null;
      g.drawImage(v, 0, 0, 64, 48); const px = g.getImageData(0, 0, 64, 48).data;
      const out = new Float32Array(64 * 48); for (let i = 0; i < out.length; i++) out[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3;
      return out;
    };
    const diff = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
    const detail = (a: Float32Array) => {          // mean neighbour difference in the centre of the frame
      let s = 0, n = 0;
      for (let y = 8; y < 40; y++) for (let x = 10; x < 54; x++) { const i = y * 64 + x; s += Math.abs(a[i] - a[i + 1]) + Math.abs(a[i] - a[i + 64]); n += 2; }
      return s / n;
    };
    let prev: Float32Array | null = null, still = 0;
    const id = window.setInterval(() => {
      const f = sample(); if (!f) return;
      if (!prev) { prev = f; return; }
      const move = diff(f, prev); prev = f;
      // Changed since the photo that was not recognised? (Compared with that photo, so a card moved while
      // Gramsaathi was speaking also counts.)
      if (move > MOTION_DIFF || (shotFrame.current && diff(f, shotFrame.current) > MOTION_DIFF)) needChange.current = false;
      still = move < STILL_DIFF ? still + 1 : 0;
      const ready = frameMayShoot({ ...situation, needChange: needChange.current }) && detail(f) >= DETAIL_MIN;
      setHold(ready ? Math.min(1, still / STILL_TICKS) : 0);
      if (ready && still >= STILL_TICKS) {
        window.clearInterval(id); setHold(0); shotFrame.current = f;
        grabSharpest(1280, 0.85).then((b) => captureDoc(b, true));
      }
    }, TICK_MS);
    return () => { window.clearInterval(id); setHold(0); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, apStage, curDoc, autoShot, camOn, busy, playState, earState]);
  const locked = !sid || busy || !!slip;
  const micLocked = !canListen || busy;

  const readiness = (reports?.likely ?? []).map((s) => {
    const items = docReadiness(s.documents ?? [], docs, facts);
    return { s, items, ok: items.filter((i) => i.state !== "missing").length };
  });
  const missingDocs = [...new Set(readiness.flatMap((r) => r.items.filter((i) => i.state === "missing").map((i) => i.id)))];
  const plan = slip ? [
    ...(slip.fix_first ?? []),
    ...(missingDocs.length ? [`Collect these before applying: ${missingDocs.map((d) => DOC_LABELS[d] ?? pretty(d)).join(", ")}.`] : []),
    // ponytail: first 2 offices only; the printed slip has the full list, documents are in the readiness card
    ...(slip.go_to_offices?.length ? [`Go to ${slip.go_to_offices.slice(0, 2).join(", then ")}.`] : []),
    "Do not pay anyone to apply. Ask the officer to confirm eligibility.",
  ] : [];
  const explain = () => run("Explaining the plan in the family's language", async () => {
    const d = await api<{ text: string; audio_b64?: string }>(`/api/sessions/${sid}/explain`, postJson({ steps: plan }));
    setSpoken(d.text); lastAudio.current = d.audio_b64 ?? null; play(d.audio_b64);
  });

  const steps3 = [
    { id: "talk", label: "Talk", icon: Mic01Icon, done: !!slip || factCount >= 5 },
    { id: "apply", label: "Apply", icon: ScanIcon, done: apStage === "result" },
    { id: "slip", label: "Slip", icon: Ticket01Icon, done: !!slip },
  ] as const;
  const ease = [0.16, 1, 0.3, 1] as const;
  const enter = (i = 0) => reduce
    ? {}
    : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: i * 0.06, ease } };

  // The <video> unmounts when the Documents screen is left; reattach the live stream when it comes back.
  const attachVideo = (v: HTMLVideoElement | null) => {
    videoRef.current = v;
    if (v && streamRef.current && v.srcObject !== streamRef.current) { v.srcObject = streamRef.current; v.play().catch(() => {}); }
  };

  // Mic, hands-free switch and typed answer: shared by the Talk screen and "which scheme?".
  const micBar = (
    <>
    <div className="mt-6 mb-2 flex min-h-6 items-center justify-between gap-3 px-1 text-sm">
      <p aria-live="polite" className={cn(earState === "off" ? "text-muted-foreground" : "font-medium text-primary")}>
        {earState === "waiting" ? "Listening. Speak when you are ready."
          : earState === "hearing" ? "Hearing you. It sends when you pause."
          : quiet ? "Didn't hear anything. Tap the mic when ready."
          : handsFree ? "The mic opens after each question." : "Tap the mic to answer by voice."}
      </p>
      <button type="button" role="switch" aria-checked={handsFree} onClick={() => { setHandsFree((h) => !h); if (handsFree) stopListening(false); }}
        className="flex shrink-0 items-center gap-2 text-muted-foreground hover:text-foreground">
        Auto-listen
        <span className={cn("relative h-5 w-9 rounded-full transition-colors", handsFree ? "bg-primary" : "bg-muted")}>
          <span className={cn("absolute top-0.5 size-4 rounded-full bg-background transition-transform", handsFree ? "translate-x-[18px]" : "translate-x-0.5")} />
        </span>
      </button>
    </div>
    <div className="flex items-center gap-2 rounded-full border border-border bg-background p-1.5">
      <button type="button" disabled={micLocked}
        onClick={() => { if (earState === "off") startListening(); else stopListening(true); }}
        aria-label={earState === "off" ? "Start listening" : "Stop and send"}
        className={cn("relative grid size-12 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40",
          earState === "off" ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary")}>
        {earState === "waiting" && !reduce && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-primary/25 [animation-duration:2.4s]" />}
        <span ref={levelRef} aria-hidden style={{ transform: "scale(calc(1 + var(--lvl, 0) * 0.5))" }}
          className={cn("absolute inset-0 rounded-full border-2 border-primary transition-[transform,opacity] duration-100", earState === "off" && "opacity-0")} />
        <Icon icon={earState === "hearing" ? SentIcon : Mic01Icon} size={22} className="relative" />
      </button>
      <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget.elements.namedItem("t") as HTMLInputElement; sendText(f.value); f.value = ""; }}>
        <label htmlFor="answer" className="sr-only">Type the answer</label>
        <input id="answer" name="t" placeholder="Or type the answer" disabled={micLocked} autoComplete="off"
          className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground disabled:opacity-50" />
        <Button type="submit" size="icon" disabled={micLocked} className="size-11 shrink-0 rounded-full" aria-label="Send">
          <Icon icon={SentIcon} />
        </Button>
      </form>
    </div>
    </>
  );

  // "Read it aloud" turns into Pause while Gramsaathi talks, and Resume while paused.
  const readAloud = (what: "explain" | "repeat", label: string) => (
    playState === "stopped"
      ? <Button className="rounded-full" onClick={() => (what === "explain" ? explain() : repeat())} disabled={busy}><Icon icon={VolumeHighIcon} /> {label}</Button>
      : <Button className="rounded-full" onClick={playState === "playing" ? pauseAudio : resumeAudio} aria-live="polite">
          <Icon icon={playState === "playing" ? PauseIcon : PlayIcon} /> {playState === "playing" ? "Pause" : "Resume"}
        </Button>
  );

  const cur = app && app.current !== null ? app.docs[app.current] : null;
  const res = app?.result;

  return (
    <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6">
      {/* ── progress and session controls, only once a family is being helped ── */}
      {sid && (
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <ol className="flex rounded-full border border-border bg-card p-1" aria-label="Progress">
            {steps3.map((s) => {
              const active = view === s.id;
              const reachable = s.id !== "slip" || !!slip;
              return (
                <li key={s.id}>
                  <button onClick={() => reachable && (s.id === "apply" ? toApply() : setView(s.id))} disabled={!reachable} aria-current={active ? "step" : undefined}
                    className={cn("relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:opacity-40",
                      active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {active && <motion.span layoutId="kiosk-step" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                    <span className="relative flex items-center gap-2">
                      <Icon icon={s.done && !active ? Tick01Icon : s.icon} size={16} className={cn(s.done && !active && "text-primary")} />
                      {s.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="hidden min-w-0 flex-1 overflow-hidden sm:block">
            {(busy || steps.length > 0) && (
              <ThoughtLine key={steps[0]} steps={steps} working={busy} label="Gramsaathi is working" doneLabel="Done" color="var(--muted-foreground)" glyphColor={accent} showTimer collapseOnSettle />
            )}
          </div>
          <label htmlFor="lang" className="sr-only">Language</label>
          <select id="lang" value={lang} onChange={(e) => { setLang(e.target.value); start(e.target.value); }} disabled={busy}
            className="h-9 rounded-full border border-border bg-card px-3 text-sm">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <Button variant="ghost" className="rounded-full" onClick={() => { stopAudio(); setSid(null); setView("welcome"); }} disabled={busy}>
            <Icon icon={RotateLeft01Icon} size={16} /> New family
          </Button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={view}
          initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease }}>

          {/* ── 1. welcome: pick the language ── */}
          {view === "welcome" && (
            <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:py-6">
              <div>
                <motion.h1 {...enter(0)} className="text-4xl font-semibold leading-tight tracking-tight md:text-5xl">Which language does the family speak?</motion.h1>
                <motion.p {...enter(1)} className="mt-4 max-w-md text-lg text-muted-foreground">Gramsaathi asks a few questions out loud in that language. Answers can be spoken, tapped or typed.</motion.p>
                <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Language">
                  {LANGUAGES.map((l, i) => (
                    <motion.button key={l.code} {...enter(2 + i)} whileTap={reduce ? undefined : { scale: 0.97 }}
                      role="radio" aria-checked={lang === l.code} onClick={() => setLang(l.code)}
                      className={cn("relative rounded-2xl border px-4 py-4 text-left transition-colors",
                        lang === l.code ? "border-primary bg-accent" : "border-border bg-card hover:border-foreground/20")}>
                      <span className="block text-2xl font-medium">{l.label}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">{l.en}</span>
                      {lang === l.code && (
                        <motion.span layoutId="lang-tick" className="absolute right-3 top-3 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Icon icon={Tick01Icon} size={14} />
                        </motion.span>
                      )}
                    </motion.button>
                  ))}
                </div>
                <motion.div {...enter(9)} className="mt-8 flex flex-wrap gap-3">
                  <Button size="lg" className="h-12 rounded-full px-7 text-base" onClick={() => start()} disabled={busy}>
                    Start <Icon icon={ArrowRight01Icon} />
                  </Button>
                  <Button size="lg" variant="outline" className="h-12 rounded-full px-6 text-base" onClick={() => setResumeOpen(true)} disabled={busy}>
                    Returning family
                  </Button>
                </motion.div>
              </div>
              <motion.div {...enter(2)} className="hidden lg:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/visuals/hero-kiosk.jpg" alt="A volunteer helping an elderly woman at the panchayat kiosk" className="aspect-[4/5] w-full rounded-3xl object-cover" />
              </motion.div>
            </section>
          )}

          {/* ── 2. talk: one question at a time ── */}
          {view === "talk" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section className={cn(panel, "flex flex-col p-6 md:p-8")}>
                <div className="flex items-start gap-5">
                  <div className="shrink-0"><SignalOrb state={phase} size={84} color={accent} highlight={ACCENT_SOFT} ariaLabel="Gramsaathi status" /></div>
                  <div className="min-w-0 flex-1 pt-1">
                    <p className="text-sm text-muted-foreground">
                      {phase === "listening" ? "Listening" : phase === "thinking" ? "Thinking" : phase === "speaking" ? "Gramsaathi is speaking" : "Gramsaathi asks"}
                    </p>
                    <h2 className="mt-1 min-h-[4.5rem] break-words text-2xl font-medium leading-snug tracking-tight md:text-3xl">
                      {lastGramsaathi ? <TextType key={lastGramsaathi} text={lastGramsaathi} typingSpeed={22} loop={false} showCursor={false} /> : null}
                    </h2>
                    <button onClick={repeat} disabled={!lastGramsaathi}
                      className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary disabled:opacity-40">
                      <Icon icon={RepeatIcon} size={16} /> Hear it again
                    </button>
                  </div>
                </div>

                <div className="mt-8">
                  <p className="mb-3 text-sm text-muted-foreground">Or tap a picture</p>
                  <div className="grid grid-cols-4 gap-2">
                    {PICKS.map((p) => (
                      <motion.button key={p.label.en} whileTap={reduce ? undefined : { scale: 0.95 }} disabled={locked} onClick={() => sendText(tr(p.say, lang))}
                        className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-background px-2 py-4 text-center transition-colors hover:border-primary/50 hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
                        <Icon icon={p.icon} size={28} className="text-primary" />
                        <span className="text-sm font-medium leading-tight">{tr(p.label, lang)}</span>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {micBar}

                <details className="group mt-6">
                  <summary className="cursor-pointer list-none text-sm text-muted-foreground hover:text-foreground">
                    Conversation so far ({msgs.length})
                  </summary>
                  <div ref={logRef} className="mt-3 max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-muted/50 p-4" aria-live="polite">
                    {msgs.map((m, i) => (
                      <div key={i} className={cn("w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm",
                        m.who === "gramsaathi" && "bg-card", m.who === "user" && "ml-auto bg-primary text-primary-foreground",
                        m.who === "sys" && "mx-auto text-xs text-muted-foreground", m.who === "warn" && "mx-auto bg-destructive/10 text-xs text-destructive")}>
                        {m.text}
                      </div>
                    ))}
                  </div>
                </details>
              </section>

              <aside className="flex flex-col gap-4">
                <section className={cn(panel, "p-5")}>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-semibold">What Gramsaathi knows</h2>
                    <span className="text-sm tabular-nums text-muted-foreground">{factCount}</span>
                  </div>
                  {factCount ? (
                    <dl className="max-h-[22rem] space-y-3 overflow-y-auto pr-1">
                      <AnimatePresence initial={false}>
                        {Object.entries(facts).filter(([, v]) => v !== null && v !== "").map(([k, v]) => (
                          <motion.div key={k} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                            className="flex items-baseline justify-between gap-3 text-sm">
                            <dt className="text-muted-foreground">{pretty(k)}</dt>
                            <dd className="text-right font-medium">{v === true ? "Yes" : v === false ? "No" : String(v)}</dd>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                    </dl>
                  ) : <p className="text-sm text-muted-foreground">Answers appear here as the family speaks.</p>}
                  <div className={cn("mt-5 flex items-center gap-2 border-t border-border pt-4 text-sm",
                    integ.status === "review" ? "text-destructive" : "text-muted-foreground")}>
                    <Icon icon={integ.status === "review" ? Alert02Icon : ShieldUserIcon} size={16} />
                    {integ.status === "review" ? `Needs officer review (${integ.flags.length})` : "No integrity issues"}
                  </div>
                  {integ.flags.length > 0 && <ul className="mt-2 space-y-1 text-xs text-destructive">{integ.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
                </section>
                <Button size="lg" variant={factCount >= 4 ? "default" : "outline"} className="h-12 rounded-full text-base" onClick={toApply} disabled={busy}>
                  Next: apply for a scheme <Icon icon={ArrowRight01Icon} />
                </Button>
                <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={showSchemes} disabled={busy}>
                  <Icon icon={CheckListIcon} size={16} /> See matching schemes
                </Button>
              </aside>
            </div>
          )}

          {/* ── 3. apply: say a scheme, show each document, hear how to fix or apply ── */}
          {view === "apply" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              {apStage === "choose" && (<>
                <section className={cn(panel, "flex flex-col p-6 md:p-8")}>
                  <div className="flex items-start gap-5">
                    <div className="shrink-0"><SignalOrb state={phase} size={84} color={accent} highlight={ACCENT_SOFT} ariaLabel="Gramsaathi status" /></div>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-sm text-muted-foreground">Which scheme should we apply for?</p>
                      <h2 className="mt-1 min-h-[4.5rem] break-words text-2xl font-medium leading-snug tracking-tight md:text-3xl">
                        {lastGramsaathi ? <TextType key={lastGramsaathi} text={lastGramsaathi} typingSpeed={22} loop={false} showCursor={false} /> : null}
                      </h2>
                      <button onClick={repeat} disabled={!lastGramsaathi} className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary disabled:opacity-40">
                        <Icon icon={RepeatIcon} size={16} /> Hear it again
                      </button>
                    </div>
                  </div>
                  <p className="mt-8 text-sm text-muted-foreground">Say the name of the scheme, for example &ldquo;I want the old age pension&rdquo;, or tap it.</p>
                  <div className="mt-auto pt-4">{micBar}</div>
                </section>
                <section className={cn(panel, "p-6")}>
                  <h2 className="text-xl font-semibold tracking-tight">The family may get</h2>
                  <div className="mt-4 space-y-2">
                    {(offer?.schemes ?? []).map((s, i) => (
                      <motion.button key={s.id} {...enter(i)} onClick={() => chooseScheme(s.id)} disabled={busy}
                        className="flex w-full items-start justify-between gap-3 rounded-2xl border border-border px-4 py-3 text-left transition-colors hover:border-primary/50 hover:bg-accent disabled:opacity-50">
                        <span className="min-w-0">
                          <span className="block font-medium leading-snug">{s.name}</span>
                          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Icon icon={IdentityCardIcon} size={12} />{s.documents.length} documents</span>
                        </span>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                          s.result === "likely" ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>
                          {s.result === "likely" ? "Likely" : "Check at office"}
                        </span>
                      </motion.button>
                    ))}
                    {!offer?.schemes.length && <p className="text-sm text-muted-foreground">No scheme matches yet.</p>}
                  </div>
                  <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
                    <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={() => setView("slip")} disabled={!slip}>
                      <Icon icon={Ticket01Icon} size={16} /> Skip to the slip
                    </Button>
                  </div>
                </section>
              </>)}

              {apStage !== "choose" && app && (<>
                <section className={cn(panel, "overflow-hidden p-4")}>
                  {apStage === "scan" ? (<>
                    <ElectricBorder active={scanning} color={accent} borderRadius={18} className="rounded-[18px]">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] bg-black/40">
                        <video ref={attachVideo} muted playsInline className="size-full object-cover" />
                        {!camOn && (
                          <button onClick={cameraOn} className="absolute inset-0 grid place-items-center text-muted-foreground transition-colors hover:text-foreground">
                            <span className="flex flex-col items-center gap-2"><Icon icon={Camera01Icon} size={32} />Turn on camera</span>
                          </button>
                        )}
                        {camOn && (
                          <div aria-hidden className="pointer-events-none absolute inset-[12%] rounded-2xl border-2 border-dashed transition-colors"
                            style={{ borderColor: hold > 0 ? accent : "rgba(255,255,255,0.45)" }} />
                        )}
                        {camOn && hold === 0 && !scanning && !busy && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/40 px-4 py-2 text-sm text-white/90">
                            {autoShot ? "Hold the card inside the box for a moment. It is read by itself."
                              : "Hold the card inside the box, then press the green button."} No card? Say so.
                          </div>
                        )}
                        {hold > 0 && !scanning && (
                          <div className="absolute inset-x-0 bottom-0 bg-black/55 px-4 py-2 text-sm text-white">
                            Hold still, reading in a moment
                            <div className="mt-1 h-1 rounded-full bg-white/25"><div className="h-1 rounded-full transition-[width] duration-200" style={{ width: `${hold * 100}%`, background: accent }} /></div>
                          </div>
                        )}
                        {scanning && <div className="pointer-events-none absolute inset-0"><Scanner color1={accent} color2={ACCENT_SOFT} opacity={0.55} /></div>}
                      </div>
                    </ElectricBorder>
                    {/* The main way to scan: one big green button, labelled in the family's language too. */}
                    <button type="button" onClick={shootNow} disabled={busy || !cur}
                      className="mt-4 flex h-16 w-full items-center justify-center gap-3 rounded-full bg-green-600 text-lg font-semibold text-white shadow-lg transition-colors hover:bg-green-700 active:bg-green-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-400/60 disabled:cursor-not-allowed disabled:bg-green-600/40">
                      <Icon icon={ScanIcon} size={26} />
                      {SCAN_WORD[lang] ? <span>{SCAN_WORD[lang]} <span className="font-normal opacity-85">· Scan</span></span> : "Scan"}
                    </button>
                    <div className="mt-3 flex flex-wrap items-center gap-3 px-1">
                      <Button size="lg" variant="outline" className="rounded-full" onClick={() => fileRef.current?.click()} disabled={busy || !cur}><Icon icon={FileUploadIcon} /> Upload photo</Button>
                      <button type="button" role="switch" aria-checked={autoShot} onClick={() => setAutoShot((a) => !a)}
                        className="ml-auto flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                        Auto-capture
                        <span className={cn("relative h-5 w-9 rounded-full transition-colors", autoShot ? "bg-primary" : "bg-muted")}>
                          <span className={cn("absolute top-0.5 size-4 rounded-full bg-background transition-transform", autoShot ? "translate-x-[18px]" : "translate-x-0.5")} />
                        </span>
                      </button>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) captureDoc(f); }} />
                  </>) : res && (
                    <div className="p-3 md:p-4">
                      <span className={cn("inline-flex rounded-full px-3 py-1 text-sm font-medium",
                        res.status === "ready" ? "bg-accent text-accent-foreground" : "bg-destructive/10 text-destructive")}>
                        {res.status === "ready" ? "Ready to apply" : res.status === "fix_first" ? "Fix these first" : "Some documents are missing"}
                      </span>
                      <h2 className="mt-3 text-2xl font-semibold tracking-tight">{app.scheme.name}</h2>
                      {res.say && <p className="mt-4 rounded-2xl bg-muted p-4 leading-relaxed">{res.say}</p>}
                      {res.steps.length > 0 && (
                        <ol className="mt-5 space-y-3">
                          {res.steps.map((p, i) => (
                            <motion.li key={i} {...enter(i + 1)} className="flex gap-3">
                              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
                              <span className="pt-0.5 leading-relaxed">{p}</span>
                            </motion.li>
                          ))}
                        </ol>
                      )}
                      {res.mismatches.length > 0 && (
                        <div className="mt-5 space-y-2">
                          {res.mismatches.map((m, i) => (
                            <div key={i} className="rounded-2xl border border-destructive/40 p-3 text-sm">
                              <p className="flex items-center gap-1.5 font-medium text-destructive"><Icon icon={Alert02Icon} size={14} />{m.field} does not match</p>
                              <p className="mt-1 text-muted-foreground">{DOC_LABELS[m.doc1] ?? pretty(m.doc1)}: <span className="text-foreground">{m.value1}</span></p>
                              <p className="text-muted-foreground">{DOC_LABELS[m.doc2] ?? pretty(m.doc2)}: <span className="text-foreground">{m.value2}</span></p>
                            </div>
                          ))}
                        </div>
                      )}
                      {res.apply_at && <p className="mt-5 flex items-center gap-1.5 text-sm text-muted-foreground"><Icon icon={Location01Icon} size={14} />Apply at {res.apply_at}</p>}
                      {remindCard && <div className="mt-5">{remindCard}</div>}
                      <div className="mt-6 flex flex-wrap gap-3">
                        {readAloud("repeat", "Hear it again")}
                        <Button variant="outline" className="rounded-full" onClick={() => { setApStage("choose"); setApp(null); if (offer) speak(offer.say, offer.audio_b64); }} disabled={busy}>
                          Apply for another scheme
                        </Button>
                        <Button variant="ghost" className="rounded-full" onClick={() => setView("slip")} disabled={!slip}><Icon icon={Ticket01Icon} size={16} /> See the slip</Button>
                      </div>
                    </div>
                  )}
                </section>

                <section className={cn(panel, "flex flex-col p-6")}>
                  <p className="text-sm text-muted-foreground">Applying for</p>
                  <h2 className="text-xl font-semibold tracking-tight">{app.scheme.name}</h2>
                  {cur && (
                    <div className="mt-4 rounded-2xl bg-accent p-4">
                      <p className="text-xs font-medium text-accent-foreground/70">Show this to the camera</p>
                      <p className="mt-1 text-lg font-semibold text-accent-foreground">{cur.label}</p>
                      <p className="mt-1 text-sm text-accent-foreground/80">{cur.prompt}</p>
                    </div>
                  )}
                  <ol className="mt-4 space-y-2" aria-label="Documents for this scheme">
                    {app.docs.map((d, i) => {
                      const now = i === app.current;
                      return (
                        <li key={d.id} className={cn("flex items-center gap-3 rounded-2xl border px-4 py-3",
                          now ? "border-primary" : "border-border", d.status === "missing" && "border-destructive/40")}>
                          <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border",
                            d.status === "scanned" ? "border-primary bg-primary text-primary-foreground"
                              : d.status === "missing" ? "border-destructive text-destructive" : now ? "border-primary" : "border-border")}>
                            {d.status === "scanned" ? <Icon icon={Tick01Icon} size={14} /> : d.status === "missing" ? <Icon icon={Cancel01Icon} size={12} /> : <span className="text-xs tabular-nums">{i + 1}</span>}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium">{d.label}</span>
                            {d.status === "scanned" && d.extracted && (
                              <span className="block text-sm text-muted-foreground">{d.extracted.name ?? "Read"}{d.extracted.dob ? `, ${d.extracted.dob}` : ""}{d.reused ? " (read earlier)" : ""}</span>
                            )}
                            {d.status === "missing" && <span className="block text-sm text-destructive">Not with them</span>}
                            {now && (d.tries ?? 0) > 0 && <span className="block text-sm text-muted-foreground">Tried {d.tries} times</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                  {apStage === "scan" && cur && (
                    <div className="mt-auto flex flex-wrap gap-2 pt-6">
                      <Button size="lg" variant={(cur.tries ?? 0) >= 2 ? "default" : "outline"} className="flex-1 rounded-full" onClick={skipDoc} disabled={busy}>
                        <Icon icon={Cancel01Icon} size={16} /> They don&rsquo;t have it
                      </Button>
                      <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={() => setView("docs")} disabled={busy}>Scan by hand</Button>
                      <Button variant="ghost" className="w-full rounded-full text-muted-foreground" disabled={busy}
                        onClick={() => { stopAudio(); setApStage("choose"); setApp(null); if (offer) speak(offer.say, offer.audio_b64); }}>
                        Wrong scheme? Choose again
                      </Button>
                    </div>
                  )}
                </section>
              </>)}
            </div>
          )}

          {/* ── 3b. documents and live check (manual) ── */}
          {view === "docs" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <section className={cn(panel, "overflow-hidden p-4")}>
                <ElectricBorder active={checkingLive} color={accent} borderRadius={18} className="rounded-[18px]">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] bg-black/40">
                    <video ref={attachVideo} muted playsInline className="size-full object-cover" />
                    {!camOn && (
                      <button onClick={cameraOn} className="absolute inset-0 grid place-items-center text-muted-foreground transition-colors hover:text-foreground">
                        <span className="flex flex-col items-center gap-2"><Icon icon={Camera01Icon} size={32} />Turn on camera</span>
                      </button>
                    )}
                    {scanning && <div className="pointer-events-none absolute inset-0"><Scanner color1={accent} color2={ACCENT_SOFT} opacity={0.55} /></div>}
                  </div>
                </ElectricBorder>
                <div className="mt-4 flex flex-wrap items-center gap-3 px-1">
                  <Button size="lg" className="rounded-full" onClick={scanCamera} disabled={busy}><Icon icon={ScanIcon} /> Scan {DOC_TYPES.find((d) => d.code === docType)?.label}</Button>
                  <Button size="lg" variant="outline" className="rounded-full" onClick={() => fileRef.current?.click()} disabled={busy}><Icon icon={FileUploadIcon} /> Upload photo</Button>
                  <p className="text-sm text-muted-foreground">Hold the card flat and fill the frame.</p>
                </div>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) scanBlob(f); }} />
              </section>

              <section className={cn(panel, "flex flex-col p-6")}>
                <h2 className="text-xl font-semibold tracking-tight">Which card is this?</h2>
                <p className="mt-1 text-sm text-muted-foreground">Skip any card the family does not have.</p>
                <div className="mt-4 space-y-2" role="radiogroup" aria-label="Document type">
                  {DOC_TYPES.map((d) => {
                    const sel = docType === d.code; const got = docs[d.code];
                    return (
                      <button key={d.code} role="radio" aria-checked={sel} onClick={() => setDocType(d.code)}
                        className={cn("flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors",
                          sel ? "border-primary bg-accent" : "border-border hover:border-foreground/20")}>
                        <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border",
                          got ? "border-primary bg-primary text-primary-foreground" : sel ? "border-primary" : "border-border")}>
                          {got && <Icon icon={Tick01Icon} size={14} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{d.label}</span>
                          {got && <DecryptedText text={`${got.name ?? "Name not found"}${got.dob ? ", " + got.dob : ""}`} animateOn="view" speed={40} className="text-sm text-muted-foreground" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 border-t border-border pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Live check</h3>
                      <p className="text-sm text-muted-foreground">Confirms a real person is present, not a photo.</p>
                    </div>
                    {live === null
                      ? <Button variant="outline" className="shrink-0 rounded-full" onClick={liveness} disabled={busy}><Icon icon={UserCheck01Icon} size={16} /> Run</Button>
                      : <span className={cn("shrink-0 rounded-full px-3 py-1 text-sm font-medium", live ? "bg-accent text-accent-foreground" : "bg-destructive/10 text-destructive")}>{live ? "Confirmed" : "Failed"}</span>}
                  </div>
                </div>

                <div className="mt-auto pt-6">
                  <HoldButton onHold={finish} disabled={!sid || busy} holdTime={1200} fillColor={accent} fillTextColor={ACCENT_ON} doneLabel="Preparing" resetAfter={1500} className="!h-12 w-full !rounded-full">
                    Hold to get the slip
                  </HoldButton>
                </div>
              </section>
            </div>
          )}

          {/* ── 4. result ── */}
          {view === "slip" && slip && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
              <section className={cn(panel, "flex flex-col items-center gap-6 p-7 lg:sticky lg:top-24")}>
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">Likely monthly benefit</p>
                  <Counter value={slip.monthly_benefit_total ?? 0} prefix="₹" fontSize={56} textColor={ACCENT_TEXT} fontWeight={600} />
                </div>
                <TearTicket width={420} height={230} stubSize={120} background={PAPER} color={ACCENT_INK} stubBackground={ACCENT_SOFT}
                  stub={<div className="flex h-full flex-col items-center justify-center gap-1 text-center" style={{ color: ACCENT_INK }}><span className="text-xs opacity-80">Family code</span><span className="font-mono text-base font-bold">{slip.family_code}</span></div>}>
                  <div className="flex h-full flex-col justify-center gap-1.5 px-6 py-5 text-left">
                    <p className="text-xs font-medium opacity-60">Schemes that may apply</p>
                    {slip.schemes_likely.slice(0, 4).map((s) => <p key={s.name} className="truncate text-sm font-semibold">{s.name_local ?? s.name}</p>)}
                    {slip.schemes_likely.length > 4 && <p className="text-xs opacity-70">and {slip.schemes_likely.length - 4} more on the printed slip</p>}
                  </div>
                </TearTicket>
                {remindCard}
                <div className="grid w-full gap-3">
                  <Button size="lg" className="h-12 rounded-full text-base" onClick={() => setPrintOpen(true)}><Icon icon={PrinterIcon} /> Print slip</Button>
                  <div className="flex items-center gap-2">
                    <label htmlFor="phone" className="sr-only">Mobile number</label>
                    <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Mobile (optional)" inputMode="tel" className="h-11 flex-1 rounded-full px-4" />
                    <FoldSend onSend={sendWhatsApp} label="WhatsApp" successLabel="Ready" color={ACCENT_INK} background={ACCENT_SOFT} />
                  </div>
                </div>
              </section>

              <div className="grid gap-6">
                <section className={cn(panel, "p-7")}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-2xl font-semibold tracking-tight">What to do next</h2>
                    {readAloud("explain", "Read it aloud")}
                  </div>
                  <ol className="mt-6 space-y-4">
                    {plan.map((p, i) => (
                      <motion.li key={p} {...enter(i + 1)} className="flex gap-4">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
                        <span className="pt-1 leading-relaxed">{p}</span>
                      </motion.li>
                    ))}
                  </ol>
                  <AnimatePresence>
                    {spoken && (
                      <motion.p initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                        className="mt-6 rounded-2xl bg-muted p-4 text-sm leading-relaxed">{spoken}</motion.p>
                    )}
                  </AnimatePresence>
                </section>

                <section className={cn(panel, "p-7")}>
                  <h2 className="text-2xl font-semibold tracking-tight">Documents for each scheme</h2>
                  <div className="mt-5 divide-y divide-border">
                    {readiness.map(({ s, items, ok }, i) => (
                      <motion.div key={s.id} {...enter(i)} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="font-medium leading-snug">{s.name}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Icon icon={Location01Icon} size={12} />{s.apply_at}</p>
                          </div>
                          <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums",
                            ok === items.length ? "bg-accent text-accent-foreground" : "text-muted-foreground")}>{ok}/{items.length} ready</span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {items.map((d) => (
                            <span key={d.id} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs",
                              d.state === "missing" ? "border-destructive/40 text-destructive" : d.state === "scanned" ? "border-primary/40 text-foreground" : "border-border text-muted-foreground")}>
                              <Icon icon={d.state === "missing" ? Alert02Icon : Tick01Icon} size={12} />
                              {DOC_LABELS[d.id] ?? pretty(d.id)}{d.state === "said" && ", bring it"}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    ))}
                    {!readiness.length && <p className="text-sm text-muted-foreground">No likely schemes yet.</p>}
                  </div>
                </section>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* ── dialogs ── */}
      <Dialog open={resumeOpen} onOpenChange={setResumeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Returning family</DialogTitle>
            <DialogDescription>Find the last visit with the code on the family&apos;s slip, or with Aadhaar and date of birth.</DialogDescription>
          </DialogHeader>
          <div role="radiogroup" aria-label="Find the family by" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
            {([["code", "Family code"], ["aadhaar", "Aadhaar + date of birth"]] as const).map(([by, label]) => (
              <button key={by} type="button" role="radio" aria-checked={resume.by === by} onClick={() => setResume({ ...resume, by })}
                className={cn("rounded-full px-3 py-2 text-sm font-medium transition-colors",
                  resume.by === by ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </button>
            ))}
          </div>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); doResume(); }}>
            {resume.by === "code" ? (
              <div className="grid gap-2">
                <label htmlFor="fcode" className="text-sm font-medium">Family code</label>
                <Input id="fcode" autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={10} placeholder="MB34F4X5"
                  className="font-mono text-lg uppercase tracking-widest"
                  value={resume.code} onChange={(e) => setResume({ ...resume, code: e.target.value.toUpperCase() })} />
                <p className="text-xs text-muted-foreground">Printed at the top of the slip, next to &ldquo;Code&rdquo;.</p>
              </div>
            ) : (
              <>
                <div className="grid gap-2">
                  <label htmlFor="last4" className="text-sm font-medium">Aadhaar, last 4 digits</label>
                  <Input id="last4" autoFocus inputMode="numeric" maxLength={4} value={resume.last4} onChange={(e) => setResume({ ...resume, last4: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="grid gap-2">
                  <label htmlFor="dob" className="text-sm font-medium">Date of birth</label>
                  <Input id="dob" placeholder="DD/MM/YYYY" value={resume.dob} onChange={(e) => setResume({ ...resume, dob: e.target.value })} />
                </div>
                <p className="text-xs text-muted-foreground">Only a salted hash of these is stored, never the Aadhaar number.</p>
              </>
            )}
            <Button type="submit" size="lg" className="rounded-full"
              disabled={busy || (resume.by === "code" ? resume.code.replace(/[^A-Z0-9]/g, "").length !== 8 : resume.last4.length !== 4 || !resume.dob.trim())}>
              Find previous visit
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={matcherOpen && !!reports} onOpenChange={setMatcherOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Scheme matcher</DialogTitle>
            <DialogDescription>Likely monthly benefit ₹{reports?.monthly_benefit_total ?? 0}. Decided by rules, not by the AI.</DialogDescription>
          </DialogHeader>
          {reports && ([["Likely eligible", reports.likely, accent], ["Check at office", reports.check_at_office, "var(--muted-foreground)"], ["Not eligible", reports.not_eligible, DANGER[scheme]]] as const).map(([title, list, color]) =>
            list.length > 0 && (
              <div key={title}>
                <h3 className="mb-2 mt-2 text-sm font-semibold text-muted-foreground">{title} ({list.length})</h3>
                {list.map((s) => (
                  <div key={s.id} className="mb-2 rounded-2xl border border-border p-3">
                    <div className="flex items-center justify-between gap-3"><span className="font-medium">{s.name}</span><span className="text-xs tabular-nums text-muted-foreground">{s.match_pct}%</span></div>
                    <div className="mt-2 h-1 rounded-full" style={{ width: `${Math.max(s.match_pct, 2)}%`, background: color }} />
                    {s.missing.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Still need: {s.missing.map(pretty).join(", ")}</p>}
                    {s.unmet.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Not met: {s.unmet.join("; ")}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">Apply at: {s.apply_at}</p>
                  </div>
                ))}
              </div>
            ))}
        </DialogContent>
      </Dialog>

      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Slip on WhatsApp</DialogTitle>
            <DialogDescription>{qr?.sent ? "Sent to the phone." : "Scan with the phone camera. WhatsApp opens with the slip ready to save."}</DialogDescription>
          </DialogHeader>
          {qr && (
            <div className="flex flex-col items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`data:image/png;base64,${qr.png}`} alt="QR code for the WhatsApp slip" className="w-64 rounded-2xl bg-white p-3 [image-rendering:pixelated]" />
              <a href={qr.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"><Icon icon={SentIcon} size={16} />Open in WhatsApp</a>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={printOpen} onOpenChange={setPrintOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader><DialogTitle>Printable slip, {slip?.family_code}</DialogTitle></DialogHeader>
          {slip?.labels
            ? <div className="overflow-hidden rounded-2xl border border-border"><SlipSheet slip={slip} /></div>
            : <pre className="print-slip whitespace-pre-wrap rounded-2xl p-5 font-mono text-[13px] leading-snug" style={{ background: PAPER, color: ACCENT_INK }}>{slip?.print_text}</pre>}
          {printOpen && slip?.labels && <SlipPrintCopy slip={slip} />}
          <Button size="lg" className="rounded-full" onClick={() => window.print()}><Icon icon={PrinterIcon} /> Print</Button>
        </DialogContent>
      </Dialog>

      {toast && (
        <SwipeToast key={toast.id} open title={toast.title} description={toast.description} duration={5000}
          fuseColor={toast.tone === "warn" ? DANGER[scheme] : accent} onClose={() => setToast(null)} />
      )}
    </div>
  );
}
