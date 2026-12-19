"use client";
import { useSyncExternalStore } from "react";
import { PALETTES, PALETTE_KEY as KEY, DANGER_HEX, cssVars, mix, rgbOf, textOn, type Mode, type Palette } from "./palettes";

// Hex values for canvas/WebGL React Bits components that can't read CSS variables.
// They are live bindings: setPalette() rewrites them, and every component that calls useScheme() re-renders.
// The light/dark keys stay so existing call sites (ACCENT[scheme]) keep working; the site is dark-only.
export const ACCENT = { light: "", dark: "" };
export const ACCENT_RGB = { light: "", dark: "" };
export const DANGER = { light: DANGER_HEX, dark: DANGER_HEX } as const;
export let ACCENT_SOFT = "";
export let ACCENT_INK = "";
export let ACCENT_ON = ""; // readable text on an ACCENT fill
export let PAPER = "";
export let SURFACE = "";
export let ACCENT_TEXT = ""; // accent-coloured text readable on the page background

const DEFAULT = PALETTES[0];
let current = DEFAULT.id;
let mode: Mode = "dark";
const subs = new Set<() => void>();

function setVars(p: Palette) {
  const [night, deep, mid, light] = p.colors;
  ACCENT.light = ACCENT.dark = mid;
  ACCENT_RGB.light = ACCENT_RGB.dark = rgbOf(mid);
  ACCENT_SOFT = light;
  ACCENT_INK = night;
  ACCENT_ON = textOn(mid, night);
  PAPER = mix(light, "#FFFFFF", 0.75);
  SURFACE = mode === "light" ? mix(light, "#FFFFFF", 0.55) : mix(night, deep, 0.28);
  ACCENT_TEXT = mode === "light" ? deep : light;
}
setVars(DEFAULT);

export function setPalette(id: string, m: Mode = mode) {
  const p = PALETTES.find((x) => x.id === id) ?? DEFAULT;
  current = p.id; mode = m;
  setVars(p);
  const vars = cssVars(p, mode), root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.classList.toggle("dark", mode === "dark");
  try { localStorage.setItem(KEY, p.id); localStorage.setItem(KEY + "-mode", mode); localStorage.setItem(KEY + "-vars", JSON.stringify(vars)); } catch {}
  subs.forEach((f) => f());
}
export const setMode = (m: Mode) => setPalette(current, m);

/** Restores the saved palette after hydration (CSS vars are already applied by the boot script in layout). */
export function restorePalette() {
  let id: string | null = null, m: string | null = null;
  try { id = localStorage.getItem(KEY); m = localStorage.getItem(KEY + "-mode"); } catch {}
  if (id && (id !== current || m !== mode)) setPalette(id, m === "light" ? "light" : "dark");
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const snap = () => current + ":" + mode;
const useSnap = () => useSyncExternalStore(subscribe, snap, () => DEFAULT.id + ":dark").split(":");
export const usePaletteId = () => useSnap()[0];
export const useMode = () => useSnap()[1] as Mode;

/** Current light/dark mode; also re-renders the caller on any palette change. */
export const useScheme = useMode;
