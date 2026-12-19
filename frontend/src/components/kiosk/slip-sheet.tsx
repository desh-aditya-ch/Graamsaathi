"use client";
// The printed HAQ PARCHI: header, money box, scheme tables, a document checklist, and the anti-bribe reminder.
// Black on white so it prints well on any printer; all wording comes from the backend in the family's language.
import { createPortal } from "react-dom";
import type { Slip } from "@/lib/api";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function Section({ mark, title, children }: { mark: string; title: string; children: React.ReactNode }) {
  return (
    <section className="slip-avoid mt-5">
      <h2 className="mb-2 flex items-center gap-2 text-[15px] font-bold">
        <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-black text-[13px] leading-none">{mark}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const th = "border border-black/70 bg-black/[0.07] px-2 py-1.5 text-left text-[12px] font-semibold";
const td = "border border-black/70 px-2 py-1.5 align-top text-[13px]";

export function SlipSheet({ slip }: { slip: Slip }) {
  const L = slip.labels!;
  const likely = slip.schemes_likely;
  const check = slip.schemes_check;
  const carry = slip.carry_these_local?.length ? slip.carry_these_local : (slip.carry_these ?? []);
  const fix = slip.fix_first_local?.length ? slip.fix_first_local : (slip.fix_first ?? []);
  const date = (slip.generated_at ?? "").slice(0, 10).split("-").reverse().join("/");

  return (
    <article className="slip-sheet mx-auto w-full max-w-[720px] bg-white p-6 text-black [print-color-adjust:exact]">
      {/* header */}
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-black text-xl font-bold text-white">म</span>
          <div>
            <h1 className="text-xl font-bold leading-tight">{L.title}</h1>
            <p className="text-[13px] opacity-75">{L.subtitle}</p>
          </div>
        </div>
        <dl className="shrink-0 text-right text-[13px]">
          <div><dt className="inline opacity-75">{L.code}: </dt><dd className="inline font-mono text-[15px] font-bold tracking-wider">{slip.family_code}</dd></div>
          {date && <div><dt className="inline opacity-75">{L.date}: </dt><dd className="inline">{date}</dd></div>}
        </dl>
      </header>
      {L.keep_code && <p className="mt-2 text-[12px] font-medium">{L.keep_code}</p>}

      {/* money box */}
      {(slip.monthly_benefit_total ?? 0) > 0 && (
        <div className="slip-avoid mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-black px-4 py-3">
          <span className="text-[14px] font-semibold">{L.total}</span>
          <span className="text-3xl font-bold tabular-nums">{rupees(slip.monthly_benefit_total ?? 0)}</span>
          {slip.applying_for && <p className="w-full text-[13px]"><b>{L.applying}</b> {slip.applying_for_local ?? slip.applying_for}</p>}
        </div>
      )}

      {/* schemes likely */}
      {likely.length > 0 && (
        <Section mark="✓" title={L.may_apply.replace(/:$/, "")}>
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={`${th} w-10 text-center`}>{L.col_no}</th><th className={th}>{L.col_scheme}</th>
              <th className={th}>{L.col_where}</th><th className={`${th} w-24 text-right`}>{L.col_amount}</th>
            </tr></thead>
            <tbody>
              {likely.map((s, i) => (
                <tr key={s.name}>
                  <td className={`${td} text-center`}>{i + 1}</td>
                  <td className={`${td} font-semibold`}>{s.name_local ?? s.name}</td>
                  <td className={td}>{s.apply_at_local ?? s.apply_at}</td>
                  <td className={`${td} text-right tabular-nums`}>{s.monthly ? rupees(s.monthly) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* check at office */}
      {check.length > 0 && (
        <Section mark="?" title={L.check.replace(/:$/, "")}>
          <table className="w-full border-collapse">
            <thead><tr>
              <th className={`${th} w-10 text-center`}>{L.col_no}</th><th className={th}>{L.col_scheme}</th><th className={th}>{L.col_where}</th>
            </tr></thead>
            <tbody>
              {check.map((s, i) => (
                <tr key={s.name}>
                  <td className={`${td} text-center`}>{i + 1}</td>
                  <td className={td}>{s.name_local ?? s.name}</td>
                  <td className={td}>{s.apply_at_local ?? s.apply_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* documents checklist */}
      {carry.length > 0 && (
        <Section mark="☐" title={L.carry.replace(/:$/, "")}>
          <p className="-mt-1 mb-2 text-[12px] opacity-75">{L.tick}</p>
          <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 print:grid-cols-2">
            {carry.map((d) => (
              <li key={d} className="flex items-start gap-2 text-[13px]">
                <span className="mt-0.5 size-4 shrink-0 rounded-[3px] border-2 border-black" aria-hidden />
                {d}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* fix first */}
      {fix.length > 0 && (
        <Section mark="!" title={L.fix.replace(/:$/, "")}>
          <ul className="rounded-xl border-2 border-dashed border-black px-4 py-2.5">
            {fix.map((f) => <li key={f} className="py-0.5 text-[13px]">• {f}</li>)}
          </ul>
        </Section>
      )}

      {/* reminder */}
      <footer className="slip-avoid mt-6 rounded-xl bg-black px-4 py-3 text-center text-white">
        <p className="text-[15px] font-bold">{L.reminder}</p>
        <p className="text-[13px]">{L.reminder2}</p>
      </footer>
    </article>
  );
}

/** Copy of the slip that only exists for the printer (placed straight under <body>, so long slips flow onto more pages). */
export function SlipPrintCopy({ slip }: { slip: Slip }) {
  if (typeof document === "undefined") return null;
  return createPortal(<div className="print-root"><SlipSheet slip={slip} /></div>, document.body);
}
