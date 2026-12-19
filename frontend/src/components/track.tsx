"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon, Camera01Icon, VolumeHighIcon, CallIcon, Clock01Icon, Alert02Icon, Tick01Icon } from "@hugeicons/core-free-icons";
import { ACCENT, ACCENT_TEXT, SURFACE, useScheme } from "@/lib/theme";
import SplitFlapText from "@/components/SplitFlapText";
import StatusMark from "@/components/StatusMark";
import AnimatedContent from "@/components/AnimatedContent";
import { PetitionButton } from "@/components/petition";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, pretty, LANGUAGES, type Grievance, type LetterDecode, type Route } from "@/lib/api";
import { playWav, stopAudio } from "@/lib/audio";
import { cn } from "@/lib/utils";

const FLOW = ["open", "in_progress", "resolved"] as const;
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const daysLeft = (s: string) => Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000);

/** The escalation ladder: who has it now, who gets it if the deadline is missed. */
function RouteCard({ r, open }: { r: Route; open: boolean }) {
  const left = daysLeft(r.due_at);
  return (
    <div className="mt-8 rounded-2xl bg-muted/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Sent to</h3>
        {open && (
          <span className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
            r.overdue || left < 0 ? "bg-destructive/15 text-destructive" : "bg-background text-foreground")}>
            <HugeiconsIcon icon={r.overdue ? Alert02Icon : Clock01Icon} size={14} strokeWidth={1.8} />
            {r.overdue ? "Past every deadline" : left >= 0 ? `${left} days left, by ${fmtDate(r.due_at)}` : "Deadline passed"}
          </span>
        )}
      </div>
      <ol className="space-y-3">
        {r.chain.map((office, i) => {
          const now = i === r.level, done = i < r.level;
          return (
            <li key={office} className="flex items-start gap-3">
              <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
                now ? "bg-primary text-primary-foreground" : done ? "bg-destructive/15 text-destructive" : "border border-border text-muted-foreground")}>{i + 1}</span>
              <div className="min-w-0">
                <p className={cn("text-sm", now ? "font-semibold" : "text-muted-foreground", done && "line-through")}>{office}</p>
                <p className="text-xs text-muted-foreground">
                  {now ? (open ? `Has it now. ${r.sla_days} days to act.` : "Handled here.") : done ? "Missed the deadline, moved up" : "Gets it if the deadline is missed"}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
        {r.helpline && <span className="flex items-center gap-1.5"><HugeiconsIcon icon={CallIcon} size={15} strokeWidth={1.7} /> Helpline <b className="tabular-nums">{r.helpline}</b></span>}
        <span className="text-muted-foreground">{r.portal}</span>
      </div>
    </div>
  );
}

function TrackTicket({ initial }: { initial?: string }) {
  const [ticket, setTicket] = useState(initial ?? "");
  const [g, setG] = useState<Grievance | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const look = async (t: string) => {
    t = t.trim().toUpperCase();
    if (!t) return;
    setBusy(true); setErr(null); setTicket(t);
    try { setG(await api<Grievance>(`/api/grievances/${encodeURIComponent(t)}`)); }
    catch { setG(null); setErr(`No complaint found with ticket ${t}.`); }
    finally { setBusy(false); }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- open a ticket handed over from "Read a letter"
  useEffect(() => { if (initial) look(initial); }, []);

  const at = g ? FLOW.indexOf(g.status as (typeof FLOW)[number]) : -1;
  const open = !!g && (g.status === "open" || g.status === "in_progress");

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); look(ticket); }} className="flex gap-2">
        <Input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="GRV-XXXXXX" className="h-12 rounded-full px-5 font-mono text-lg uppercase" aria-label="Ticket number" />
        <Button type="submit" size="lg" className="h-12 rounded-full px-6" disabled={busy}><HugeiconsIcon icon={Search01Icon} size={18} strokeWidth={1.7} /> Track</Button>
      </form>
      {err && <p className="mt-4 text-sm text-destructive">{err}</p>}

      {g && (
        <AnimatedContent key={g.ticket + g.status} distance={30} className="mt-10 rounded-3xl border border-border bg-card p-7">
          <div className="mb-6 flex flex-wrap items-center gap-4">
            <span className="font-mono text-sm text-muted-foreground">{g.ticket}</span>
            <SplitFlapText text={pretty(g.status).toUpperCase()} padTo={11} fontSize={26} tileColor={SURFACE} textColor={ACCENT_TEXT} />
            <div className="ml-auto"><PetitionButton ticket={g.ticket} /></div>
          </div>
          <div className="mb-8 flex flex-wrap gap-6">
            {FLOW.map((s, i) => (
              <StatusMark key={s} label={pretty(s)} size={22} color={ACCENT.dark} doneColor={ACCENT.dark}
                status={g.status === "rejected" ? (i === 0 ? "done" : "failed") : i < at || g.status === "resolved" ? "done" : i === at ? "running" : "pending"} />
            ))}
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Problem</dt><dd className="mt-1 font-medium">{pretty(g.issue_type)}</dd></div>
            <div><dt className="text-muted-foreground">Scheme</dt><dd className="mt-1 font-medium">{g.scheme || "-"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">What was said</dt><dd className="mt-1">“{g.text}”</dd></div>
            <div className="sm:col-span-2"><dt className="text-muted-foreground">Summary for the officer</dt><dd className="mt-1">{g.summary_en}</dd></div>
            <div><dt className="text-muted-foreground">Filed</dt><dd className="mt-1">{new Date(g.created_at).toLocaleString()}</dd></div>
            <div><dt className="text-muted-foreground">Last update</dt><dd className="mt-1">{new Date(g.updated_at).toLocaleString()}</dd></div>
          </dl>
          {g.related && (
            <p className="mt-5 text-sm">A bribe was also reported. It has its own ticket for the Anti-Corruption Bureau:{" "}
              <button className="font-mono font-medium text-primary underline underline-offset-4" onClick={() => look(g.related!)}>{g.related}</button></p>
          )}
          {g.note && <p className="mt-6 border-l-2 border-primary pl-4 text-sm"><span className="text-muted-foreground">Officer note: </span>{g.note}</p>}
          {g.route && <RouteCard r={g.route} open={open} />}
        </AnimatedContent>
      )}
    </>
  );
}

/** Rejection decoder: photo of a letter -> what it means, what to do, an appeal, and a routed ticket. */
function ReadLetter({ onTicket }: { onTicket: (t: string) => void }) {
  const reduce = useReducedMotion();
  const fileRef = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState<string>("te-IN");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<LetterDecode | null>(null);

  const read = async (f: File) => {
    stopAudio(); setRes(null); setErr(null); setBusy(true);
    setPreview(URL.createObjectURL(f));
    const fd = new FormData(); fd.append("image", f); fd.append("language", lang);
    try {
      const r = await api<LetterDecode>("/api/grievances/decode", { method: "POST", body: fd });
      setRes(r); playWav(r.audio_b64);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const d = res?.decode;
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="space-y-3">
        <label className="block text-sm text-muted-foreground" htmlFor="letter-lang">Explain it in</label>
        <select id="letter-lang" value={lang} onChange={(e) => setLang(e.target.value)} className="h-11 w-full rounded-full border border-border bg-background px-4 text-sm">
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ""; }} />
        <button onClick={() => fileRef.current?.click()} disabled={busy}
          className="relative grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-3xl border-2 border-dashed border-border bg-card text-center transition-colors hover:border-primary disabled:opacity-60">
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
          {preview ? <img src={preview} alt="The letter" className="absolute inset-0 size-full object-cover" /> : (
            <span className="px-6 text-sm text-muted-foreground">
              <HugeiconsIcon icon={Camera01Icon} size={32} strokeWidth={1.5} className="mx-auto mb-3 text-foreground" />
              Take a photo of the rejection letter, notice or SMS
            </span>
          )}
          {busy && <span className="absolute inset-0 grid place-items-center bg-background/70 text-sm font-medium">Reading the letter...</span>}
        </button>
        {preview && !busy && <Button variant="outline" className="w-full rounded-full" onClick={() => fileRef.current?.click()}>Another letter</Button>}
      </div>

      <div aria-live="polite">
        {err && <p className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{err}</p>}
        {busy && <div className="space-y-3">{[80, 60, 70, 45].map((w) => <div key={w} className="h-5 animate-pulse rounded-full bg-muted" style={{ width: `${w}%` }} />)}</div>}
        {!res && !busy && !err && (
          <div className="rounded-3xl bg-muted/50 p-6 text-sm leading-relaxed text-muted-foreground">
            Gramsaathi reads the letter, says in plain words why the application was stopped, tells the family what to fix,
            and writes an appeal addressed to the right office. A complaint ticket is opened so it can be tracked.
          </div>
        )}
        <AnimatePresence>
          {d && (
            <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="rounded-3xl border border-border bg-card p-6">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {d.scheme && <span className="font-semibold">{d.scheme}</span>}
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                    d.status === "rejected" ? "bg-destructive/15 text-destructive" : "bg-secondary")}>{d.status}</span>
                  {d.application_number && <span className="font-mono text-xs text-muted-foreground">#{d.application_number}</span>}
                </div>
                <p className="text-lg leading-relaxed">{d.explain}</p>
                {res?.audio_b64 && (
                  <Button variant="ghost" className="mt-2 -ml-3 rounded-full" onClick={() => playWav(res.audio_b64)}>
                    <HugeiconsIcon icon={VolumeHighIcon} size={18} strokeWidth={1.7} /> Read it aloud
                  </Button>
                )}
                {d.reason_as_written && <p className="mt-4 border-l-2 border-border pl-3 text-sm text-muted-foreground">Printed reason: {d.reason_as_written}</p>}
              </div>

              {!!d.steps?.length && (
                <div>
                  <h3 className="mb-3 font-semibold">What to do now {d.fixable && <span className="ml-1 text-sm font-normal text-primary">This can be fixed</span>}</h3>
                  <ol className="space-y-2">
                    {d.steps.map((s, i) => (
                      <li key={i} className="flex gap-3 rounded-2xl bg-muted/60 p-3 text-sm">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>{s}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {!!d.documents_needed?.length && (
                <div className="flex flex-wrap gap-2">
                  {d.documents_needed.map((x) => <span key={x} className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm"><HugeiconsIcon icon={Tick01Icon} size={14} strokeWidth={2} />{x}</span>)}
                </div>
              )}

              {res?.ticket && (
                <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-accent p-5 text-accent-foreground">
                  <div className="mr-auto min-w-0">
                    <p className="text-sm">Complaint opened, sent to {res.office}</p>
                    <button className="font-mono text-lg font-semibold underline underline-offset-4" onClick={() => onTicket(res.ticket!)}>{res.ticket}</button>
                  </div>
                  <PetitionButton ticket={res.ticket} label="Print appeal" />
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function Track() {
  useScheme(); // re-render on palette change
  const [tab, setTab] = useState<"track" | "letter">("track");
  const [jump, setJump] = useState<string | undefined>();

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-16">
      <h1 className="mb-3 text-4xl font-semibold tracking-tight md:text-5xl">{tab === "track" ? "Where is my complaint?" : "What does this letter mean?"}</h1>
      <p className="mb-8 text-muted-foreground">
        {tab === "track" ? "Enter the ticket number Gramsaathi gave you, like GRV-7Q2KX9." : "Got a rejection or a notice you can't read? Show it to Gramsaathi."}
      </p>
      <div role="tablist" className="mb-8 inline-flex rounded-full bg-muted p-1 text-sm">
        {([["track", "Track a complaint"], ["letter", "Read a letter"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn("relative rounded-full px-5 py-2 transition-colors", tab === k ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {tab === k && <motion.span layoutId="track-tab" className="absolute inset-0 rounded-full bg-background shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className="relative">{l}</span>
          </button>
        ))}
      </div>
      {tab === "track"
        ? <TrackTicket key={jump} initial={jump} />
        : <ReadLetter onTicket={(t) => { setJump(t); setTab("track"); }} />}
    </div>
  );
}
