"use client";
import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PrinterIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, type Petition } from "@/lib/api";

/** "Print petition" button: fetches (or reuses) the ticket's petition and shows it ready to print. */
export function PetitionButton({ ticket, label = "Print petition", size = "lg" }: { ticket: string; label?: string; size?: "sm" | "lg" }) {
  const [p, setP] = useState<Petition | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<"local" | "en">("local");

  const show = async () => {
    setOpen(true);
    if (p) return;
    setBusy(true); setErr(null);
    try { const x = await api<Petition>(`/api/grievances/${ticket}/petition`); setP(x); if (!x.local) setLang("en"); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const text = p ? (lang === "local" && p.local ? p.local : p.en) : "";
  return (
    <>
      <Button variant="outline" size={size} className="rounded-full" onClick={show}>
        <HugeiconsIcon icon={PrinterIcon} size={16} strokeWidth={1.7} /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Petition for {ticket}</DialogTitle>
            <DialogDescription>{p ? `Addressed to ${p.office}. Fill the blanks, sign, and hand it in.` : "Writing the petition..."}</DialogDescription>
          </DialogHeader>
          {busy && <div className="h-64 animate-pulse rounded-2xl bg-muted" />}
          {err && <p className="text-sm text-destructive">{err}</p>}
          {p && (
            <>
              {p.local && (
                <div className="flex gap-1 rounded-full bg-muted p-1 text-sm">
                  {(["local", "en"] as const).map((l) => (
                    <button key={l} onClick={() => setLang(l)} className={"flex-1 rounded-full py-1.5 " + (lang === l ? "bg-background font-medium shadow-sm" : "text-muted-foreground")}>
                      {l === "local" ? p.lang_name : "English"}
                    </button>
                  ))}
                </div>
              )}
              <pre className="print-slip whitespace-pre-wrap rounded-2xl border border-border bg-background p-5 font-sans text-sm leading-relaxed">{text}</pre>
              <Button size="lg" className="rounded-full" onClick={() => window.print()}>
                <HugeiconsIcon icon={PrinterIcon} size={18} strokeWidth={1.7} /> Print
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
