"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PaintBoardIcon, Cancel01Icon, Tick01Icon } from "@hugeicons/core-free-icons";
import { PALETTES } from "@/lib/palettes";
import { restorePalette, setMode, setPalette, useMode, usePaletteId } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Floating theme switcher. No backdrop, so the page recolours live behind it while choosing. */
export function PalettePicker() {
  const id = usePaletteId();
  const mode = useMode();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => { restorePalette(); }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => panel.current && !panel.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const active = PALETTES.find((p) => p.id === id) ?? PALETTES[0];

  return (
    <div ref={panel} className="print:hidden">
      <AnimatePresence>
        {open && (
          <motion.div role="dialog" aria-label="Colour palette"
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: "bottom right" }}
            className="fixed bottom-20 right-5 z-50 w-[min(92vw,380px)] rounded-3xl border border-border bg-popover p-4 shadow-2xl shadow-black/40">
            <div className="mb-3 flex items-center justify-between px-1">
              <div>
                <h2 className="font-semibold">Colour palette</h2>
                <p className="text-sm text-muted-foreground">{active.name}, {mode}. Saved in this browser.</p>
              </div>
              <button onClick={() => setOpen(false)} aria-label="Close" className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                <HugeiconsIcon icon={Cancel01Icon} size={18} strokeWidth={1.7} />
              </button>
            </div>
            <div role="radiogroup" aria-label="Mode" className="relative mb-3 grid grid-cols-2 rounded-full bg-muted p-1 text-sm">
              {(["dark", "light"] as const).map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                  className={cn("relative rounded-full py-1.5 capitalize transition-colors", mode === m ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {mode === m && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-full bg-background shadow-sm" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                  <span className="relative">{m}</span>
                </button>
              ))}
            </div>
            <div className="grid max-h-[60vh] grid-cols-3 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Palettes">
              {PALETTES.map((p) => {
                const on = p.id === id;
                return (
                  <button key={p.id} role="radio" aria-checked={on} onClick={() => setPalette(p.id)}
                    className={cn("group rounded-2xl border p-1.5 text-left transition-colors",
                      on ? "border-primary" : "border-transparent hover:border-border")}>
                    <span className="relative flex h-12 overflow-hidden rounded-xl">
                      {p.colors.map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}
                      {on && (
                        <span className="absolute inset-0 grid place-items-center">
                          <span className="grid size-6 place-items-center rounded-full bg-black/45 text-white">
                            <HugeiconsIcon icon={Tick01Icon} size={14} strokeWidth={2} />
                          </span>
                        </span>
                      )}
                    </span>
                    <span className={cn("mt-1.5 block truncate px-1 text-xs", on ? "font-medium text-foreground" : "text-muted-foreground")}>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <button onClick={() => setOpen((o) => !o)} aria-label="Change colour palette" aria-expanded={open}
        className="fixed bottom-5 right-5 z-50 grid size-12 place-items-center rounded-full border border-border bg-popover text-foreground shadow-lg shadow-black/30 transition-transform hover:scale-105 active:scale-95">
        <HugeiconsIcon icon={PaintBoardIcon} size={22} strokeWidth={1.7} />
      </button>
    </div>
  );
}
