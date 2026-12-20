"use client";
import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CallIcon, Mic01Icon, Tick01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, postJson, LANGUAGES } from "@/lib/api";
import { cn } from "@/lib/utils";

type CallConfig = { calling: boolean; agent_id: string | null; fixed_number: string | null };

/** "Gramsaathi will call you": the ElevenLabs phone agent rings the visitor, or they talk to it on the web.
 *  Hidden until the backend has the ElevenLabs settings (GET /api/call/config). */
export function CallMe({ className, standalone }: { className?: string; standalone?: boolean }) {
  const [cfg, setCfg] = useState<CallConfig | null | undefined>(undefined);   // undefined = still loading
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [lang, setLang] = useState<string>("te-IN");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<CallConfig>("/api/call/config").then(setCfg).catch(() => setCfg(null));
  }, []);

  if (!cfg || (!cfg.calling && !cfg.agent_id)) {
    // On its own page an empty screen would look broken, so say why instead.
    return standalone ? (
      <section className={cn("rounded-3xl border border-border bg-card p-7 text-muted-foreground", className)}>
        {cfg === undefined ? "Checking if calling is available…" : "Phone calls are not set up on this kiosk yet."}
      </section>
    ) : null;
  }

  const fixed = cfg.fixed_number;                       // demo: backend always calls one verified number
  const digits = phone.replace(/\D/g, "").slice(-10);
  const valid = !!fixed || /^[6-9]\d{9}$/.test(digits);
  const shown = fixed ?? digits;

  const call = async () => {
    if (!valid) { setErr("Enter a 10-digit mobile number."); return; }
    setBusy(true); setErr(null);
    try {
      await api("/api/call/me", postJson({ phone: fixed ? undefined : digits, name: name.trim(), language: lang }));
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not start the call.");
    } finally { setBusy(false); }
  };

  return (
    <section className={cn("rounded-3xl border border-border bg-card p-7", className)}>
      <h2 className="text-2xl font-semibold tracking-tight">Talk to Gramsaathi on the phone</h2>
      <p className="mt-2 text-muted-foreground">
        Ask which schemes your family can get, which documents to carry, or the status of a complaint. In your language.
      </p>

      {cfg.calling && (done ? (
        <p className="mt-6 flex items-center gap-2 rounded-2xl bg-muted/60 p-4 font-medium">
          <HugeiconsIcon icon={Tick01Icon} size={18} strokeWidth={2} /> Gramsaathi is calling +91 {shown} now. Please pick up.
        </p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); call(); }}
          className={cn("mt-6 grid gap-3", fixed ? "sm:grid-cols-[1fr_auto]" : "sm:grid-cols-[1fr_1fr_auto]")}>
          {fixed
            ? null
            : <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel"
                placeholder="Mobile number" aria-label="Mobile number" className="h-12 rounded-full px-5 text-lg tabular-nums" />}
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name (optional)"
            aria-label="Your name" className="h-12 rounded-full px-5" />
          <Button type="submit" size="lg" className="h-12 rounded-full px-6" disabled={busy}>
            <HugeiconsIcon icon={CallIcon} size={18} strokeWidth={1.7} /> {busy ? "Calling…" : "Call me"}
          </Button>
          <div className={cn("flex flex-wrap gap-2", fixed ? "sm:col-span-2" : "sm:col-span-3")} role="radiogroup" aria-label="Language">
            {LANGUAGES.map((l) => (
              <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} onClick={() => setLang(l.code)}
                className={cn("rounded-full px-4 py-1.5 text-sm transition-colors",
                  lang === l.code ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                {l.label}
              </button>
            ))}
          </div>
        </form>
      ))}
      {err && <p className="mt-3 text-sm text-destructive">{err}</p>}

      {cfg.agent_id && (
        <a href={`https://elevenlabs.io/app/talk-to?agent_id=${encodeURIComponent(cfg.agent_id)}`} target="_blank" rel="noreferrer"
          className="mt-5 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4">
          <HugeiconsIcon icon={Mic01Icon} size={16} strokeWidth={1.7} /> No phone handy? Talk on the web instead
        </a>
      )}
    </section>
  );
}
