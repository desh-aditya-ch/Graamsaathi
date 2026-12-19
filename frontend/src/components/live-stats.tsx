"use client";
import { useEffect, useState } from "react";
import CountUp from "@/components/CountUp";
import { api } from "@/lib/api";

type Overview = { families_served_this_month?: number; avg_schemes_per_family?: number; fee_demands_reported?: number };

// Real numbers from the backend, laid out as plain figures (no cards).
export function LiveStats() {
  const [o, setO] = useState<Overview | null>(null);
  const [g, setG] = useState(0);
  const [err, setErr] = useState(false);

  useEffect(() => {
    api<Overview>("/api/dashboard/").then(setO).catch(() => setErr(true));
    api<Record<string, Record<string, number>>>("/api/dashboard/grievances")
      .then((d) => setG(Object.values(d).reduce((a, s) => a + Object.values(s).reduce((x, y) => x + y, 0), 0)))
      .catch(() => {});
  }, []);

  const items = [
    { n: o?.families_served_this_month ?? 0, label: "families helped in the last 30 days" },
    { n: o?.avg_schemes_per_family ?? 0, label: "schemes found per family", decimals: 1 },
    { n: g, label: "complaints filed by voice" },
    { n: o?.fee_demands_reported ?? 0, label: "bribe demands reported" },
  ];

  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4">
        {items.map((it) => (
          <div key={it.label} className="border-l border-border pl-5">
            <dd className="text-4xl font-semibold tracking-tight tabular-nums md:text-5xl">
              {o || err ? <CountUp to={it.n} decimals={it.decimals ?? 0} duration={1.6} /> : <span className="text-muted-foreground">0</span>}
            </dd>
            <dt className="mt-2 text-sm text-muted-foreground">{it.label}</dt>
          </div>
        ))}
      </dl>
      {err && <p className="mt-4 text-xs text-muted-foreground">Live numbers appear once the backend is running.</p>}
    </div>
  );
}
