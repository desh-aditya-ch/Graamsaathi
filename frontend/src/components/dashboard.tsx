"use client";
import { useCallback, useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { RefreshIcon, ShieldUserIcon, Idea01Icon, MoneyBag02Icon, Alert02Icon } from "@hugeicons/core-free-icons";
import { PetitionButton } from "@/components/petition";
import { ACCENT_RGB, DANGER, useScheme } from "@/lib/theme";
import CountUp from "@/components/CountUp";
import SpotlightCard from "@/components/SpotlightCard";
import AnimatedContent from "@/components/AnimatedContent";
import AnimatedList from "@/components/AnimatedList";
import Radar from "@/components/Radar";
import BlurText from "@/components/BlurText";
import { Button } from "@/components/ui/button";
import { api, pretty, rupees, LANGUAGES, type Grievance, type Integrity, type Unclaimed } from "@/lib/api";
import { cn } from "@/lib/utils";

type Overview = { families_served_this_month: number; avg_schemes_per_family?: number; fee_demands_reported?: number; privacy_note?: string };
type Flagged = { session_id: string; language: string; started_at: string; integrity: Integrity };
const STATUSES = ["open", "in_progress", "resolved", "rejected"] as const;

// Turns the numbers into something the panchayat can do this week.
function suggestions(blocks: { issue: string; count: number }[], bribes: number): string[] {
  const out = blocks.slice(0, 2).map((b) => {
    const k = b.issue.toLowerCase();
    if (k.includes("dob") || k.includes("date") || k.includes("age")) return `${b.count} families have a date of birth that differs between cards. Hold a correction camp with the Aadhaar Seva Kendra.`;
    if (k.includes("name")) return `${b.count} families have names spelled differently on Aadhaar and passbook. Ask the bank branch for a passbook correction day.`;
    if (k.includes("gender")) return `${b.count} families have gender mismatches. Arrange an Aadhaar update camp.`;
    return `${b.count} families are blocked by ${b.issue.toLowerCase()}. Set up a document help desk at the panchayat.`;
  });
  if (bribes > 0) out.push(`${bribes} bribe demands were reported. Put up a "No fee to apply" notice and send the complaints to the MPDO.`);
  return out;
}

export function Dashboard() {
  const scheme = useScheme(); // re-renders on palette change
  const [o, setO] = useState<Overview | null>(null);
  const [blocks, setBlocks] = useState<{ issue: string; count: number; pct: number }[]>([]);
  const [langs, setLangs] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Flagged[]>([]);
  const [grv, setGrv] = useState<Grievance[]>([]);
  const [money, setMoney] = useState<Unclaimed | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b, c, d, e, f] = await Promise.all([
        api<Overview>("/api/dashboard/"), api<typeof blocks>("/api/dashboard/blocks"),
        api<Record<string, number>>("/api/dashboard/languages"), api<Flagged[]>("/api/dashboard/flagged"),
        api<Grievance[]>("/api/grievances/?limit=50"), api<Unclaimed>("/api/dashboard/unclaimed"),
      ]);
      setO(a); setBlocks(b); setLangs(c); setFlagged(d); setGrv(e); setMoney(f); setErr(null);
    } catch (x) { setErr((x as Error).message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
  useEffect(() => { load(); }, [load]);

  const setStatus = async (ticket: string, status: string) => {
    setSaving(ticket);
    try {
      const g = await api<Grievance>(`/api/grievances/${ticket}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note: `Marked ${pretty(status)} from the panchayat dashboard` }),
      });
      setGrv((x) => x.map((y) => (y.ticket === ticket ? g : y)));
    } catch (x) { setErr((x as Error).message); }
    finally { setSaving(null); }
  };

  const totalLang = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const openCount = grv.filter((g) => g.status === "open").length;
  const stats = [
    { n: o?.families_served_this_month ?? 0, label: "Families helped (30 days)" },
    { n: o?.avg_schemes_per_family ?? 0, label: "Schemes found per family", d: 1 },
    { n: openCount, label: "Open complaints" },
    { n: o?.fee_demands_reported ?? 0, label: "Bribe demands reported" },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10">
      <div className="mb-8 flex flex-wrap items-end gap-4">
        <div>
          <BlurText text="What the kiosk is seeing" className="text-4xl font-semibold tracking-tight md:text-5xl" animateBy="words" delay={70} />
          <p className="mt-2 text-sm text-muted-foreground">{o?.privacy_note ?? "Counts only, no names. Small groups are hidden for privacy."}</p>
        </div>
        <Button variant="outline" size="lg" className="ml-auto rounded-full" onClick={load}><HugeiconsIcon icon={RefreshIcon} size={18} strokeWidth={1.7} /> Refresh</Button>
      </div>
      {err && <p className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Backend not reachable: {err}</p>}

      <div className="grid gap-5 md:grid-cols-4">
        {stats.map((s, i) => (
          <AnimatedContent key={s.label} distance={30} delay={i * 0.08}>
            <SpotlightCard theme={scheme} className="rounded-3xl border border-border bg-card p-6" spotlightColor={`rgba(${ACCENT_RGB.dark}, 0.18)`}>
              <div className="text-5xl font-semibold tracking-tight tabular-nums text-primary">
                <CountUp to={s.n} decimals={s.d ?? 0} duration={1.4} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{s.label}</p>
            </SpotlightCard>
          </AnimatedContent>
        ))}
      </div>

      {money && (
        <AnimatedContent distance={30}>
          <section className="mt-6 grid grid-cols-1 gap-8 rounded-3xl border border-border bg-card p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:p-8">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold"><HugeiconsIcon icon={MoneyBag02Icon} size={22} strokeWidth={1.7} />Money families are owed, not yet reaching them</h2>
              <div className="mt-5 text-5xl font-semibold tracking-tight tabular-nums text-primary md:text-6xl">
                ₹<CountUp to={money.monthly_total} duration={1.6} separator="," />
                <span className="ml-1 text-xl font-normal text-muted-foreground">/month</span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {rupees(money.yearly_total)} a year across {money.families} families who visited in the last 90 days.
                Each of them is likely eligible but not yet receiving it.
              </p>
            </div>
            <div className="min-w-0">
              <h3 className="mb-3 text-sm font-medium text-muted-foreground">Where it is stuck</h3>
              {money.areas.length ? money.areas.map((a) => {
                const top = money.areas[0]?.monthly || 1;
                return (
                  <div key={a.area} className="mb-4">
                    <div className="mb-1.5 flex justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{a.area}{a.grouped ? ` (${a.grouped} areas)` : ""}</span>
                      <span className="shrink-0 tabular-nums">{rupees(a.monthly)}<span className="text-muted-foreground">/mo, {a.families} families</span></span>
                    </div>
                    <div className="h-2.5 rounded-full bg-primary" style={{ width: `${Math.max((a.monthly / top) * 100, 3)}%` }} />
                  </div>
                );
              }) : <p className="text-sm text-muted-foreground">No finished slips yet.</p>}
              <p className="mt-4 text-xs text-muted-foreground">{money.privacy_note}</p>
            </div>
          </section>
        </AnimatedContent>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-border bg-card p-6">
          <h2 className="mb-4 text-xl font-semibold">What blocks families most</h2>
          {suggestions(blocks, o?.fee_demands_reported ?? 0).map((t) => (
            <p key={t} className="mb-5 flex gap-3 rounded-2xl bg-accent p-4 text-sm leading-relaxed text-accent-foreground">
              <HugeiconsIcon icon={Idea01Icon} size={20} strokeWidth={1.7} className="shrink-0" /><span><b>Suggested action. </b>{t}</span>
            </p>
          ))}
          {blocks.length ? blocks.map((b) => (
            <div key={b.issue} className="mb-3">
              <div className="mb-1 flex justify-between text-sm"><span>{b.issue}</span><span className="text-muted-foreground">{b.count} families</span></div>
              <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(b.pct, 2)}%` }} />
            </div>
          )) : <p className="text-sm text-muted-foreground">Not enough families yet to show (privacy minimum is 5).</p>}

          <h2 className="mb-4 mt-8 text-xl font-semibold">Languages used</h2>
          {Object.entries(langs).map(([code, n]) => (
            <div key={code} className="mb-3">
              <div className="mb-1 flex justify-between text-sm">
                <span>{LANGUAGES.find((l) => l.code === code)?.en ?? code}</span><span className="text-muted-foreground">{n}</span>
              </div>
              <div className="h-1.5 rounded-full bg-primary/50" style={{ width: `${(n / totalLang) * 100}%` }} />
            </div>
          ))}
        </section>

        <section className="relative overflow-hidden rounded-3xl border border-destructive/30 bg-card p-6">
          <div className="pointer-events-none absolute -right-24 -top-24 size-72 opacity-40">
            <Radar color={DANGER.dark} targets={Math.min(flagged.length, 8)} />
          </div>
          <h2 className="relative mb-1 flex items-center gap-2 text-xl font-semibold"><HugeiconsIcon icon={ShieldUserIcon} size={20} strokeWidth={1.7} className="text-destructive" />Sessions flagged for review</h2>
          <p className="relative mb-4 text-sm text-muted-foreground">Flagged sessions are not rejected. An officer checks them.</p>
          {flagged.length ? (
            <AnimatedList
              items={flagged.map((f) => ({
                id: f.session_id,
                title: f.integrity.flags[0] ?? "Review",
                description: f.integrity.flags.slice(1).join("; ") || undefined,
                meta: `${LANGUAGES.find((l) => l.code === f.language)?.en ?? f.language} · ${new Date(f.started_at).toLocaleDateString()}`,
              }))}
              maxHeight={340} showGradients theme={scheme} accentColor={DANGER.dark} enableArrowNavigation={false}
              style={{ "--al-frame": "var(--muted)", "--al-tile": "var(--card)", "--al-ink": "var(--foreground)", "--al-muted": "var(--muted-foreground)" } as React.CSSProperties}
            />
          ) : <p className="relative text-sm text-muted-foreground">Nothing flagged.</p>}
        </section>
      </div>

      <section className="mt-6 rounded-3xl border border-border bg-card p-6">
        <h2 className="mb-1 text-xl font-semibold">Complaints filed by voice</h2>
        <p className="mb-4 text-sm text-muted-foreground">Each one is routed to the office that must act. A missed deadline moves it one office up.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr><th className="py-2 pr-4">Ticket</th><th className="pr-4">Type</th><th className="pr-4">Scheme</th><th className="pr-4">Summary</th><th className="pr-4">Sent to</th><th className="pr-4">Status</th><th></th></tr>
            </thead>
            <tbody>
              {grv.map((g) => (
                <tr key={g.ticket} className="border-t border-border/50 align-top">
                  <td className="whitespace-nowrap py-3 pr-4 font-mono">{g.ticket}</td>
                  <td className="pr-4"><span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs", g.issue_type === "bribe_demand" ? "bg-destructive/15 text-destructive" : "bg-secondary")}>{pretty(g.issue_type)}</span></td>
                  <td className="pr-4">{g.scheme || "-"}</td>
                  <td className="max-w-sm pr-4 text-muted-foreground">{g.summary_en}</td>
                  <td className="min-w-48 pr-4">
                    {g.route && <>
                      <p className="font-medium">{g.route.office}</p>
                      <p className={cn("mt-0.5 flex items-center gap-1 text-xs", g.route.escalated || g.route.overdue ? "text-destructive" : "text-muted-foreground")}>
                        {(g.route.escalated || g.route.overdue) && <HugeiconsIcon icon={Alert02Icon} size={12} strokeWidth={2} />}
                        {g.status === "resolved" || g.status === "rejected" ? "Closed" : g.route.overdue ? "Past every deadline" : `${g.route.escalated ? "Escalated, " : ""}due ${new Date(g.route.due_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                      </p>
                    </>}
                  </td>
                  <td className="pr-4">
                    <select value={g.status} disabled={saving === g.ticket} onChange={(e) => setStatus(g.ticket, e.target.value)}
                      className="rounded-full border border-border bg-background px-3 py-1 text-xs">
                      {STATUSES.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}
                    </select>
                  </td>
                  <td><PetitionButton ticket={g.ticket} label="Petition" size="sm" /></td>
                </tr>
              ))}
              {!grv.length && <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">No complaints yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
