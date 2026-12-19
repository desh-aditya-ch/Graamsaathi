// Each palette is four colours, darkest to lightest: night (page), deep (tinted surfaces), mid (fills, glows), light (buttons, highlights).
// Every theme token is derived from these four, so a palette is all you need to add a new look.
export type Palette = { id: string; name: string; colors: [string, string, string, string] };

export const PALETTES: Palette[] = [
  { id: "jade", name: "Jade", colors: ["#091413", "#285A48", "#408A71", "#B0E4CC"] },
  { id: "emerald", name: "Emerald", colors: ["#06110C", "#134A32", "#1FA36B", "#A8EBCB"] },
  { id: "moss", name: "Moss", colors: ["#0B120C", "#2F4A2A", "#5E8C4A", "#CDE4B5"] },
  { id: "lime", name: "Lime", colors: ["#0B1209", "#2E4A1F", "#7BB33E", "#D7F0B4"] },
  { id: "teal", name: "Ocean teal", colors: ["#061214", "#14454C", "#1F8A93", "#A6E3E6"] },
  { id: "arctic", name: "Arctic", colors: ["#0A1016", "#223845", "#4F8CA8", "#CDE7F2"] },
  { id: "midnight", name: "Midnight", colors: ["#070B14", "#172544", "#2F6FD6", "#B6D0FA"] },
  { id: "cobalt", name: "Cobalt", colors: ["#0A0E1A", "#1E2F5C", "#3A55CF", "#B9C6F5"] },
  { id: "indigo", name: "Indigo", colors: ["#0D0B1A", "#2C2459", "#5B4BC4", "#CBC3F5"] },
  { id: "lavender", name: "Lavender", colors: ["#110F17", "#3A3350", "#8A7CC2", "#DDD6F7"] },
  { id: "plum", name: "Plum", colors: ["#140A12", "#4A1D3F", "#8E3B78", "#EBC1DE"] },
  { id: "aubergine", name: "Aubergine gold", colors: ["#120C14", "#3F2546", "#A8864A", "#EFDDB6"] },
  { id: "rose", name: "Rose", colors: ["#160C0E", "#5A2230", "#C24A64", "#F5C2CD"] },
  { id: "slate-rose", name: "Slate rose", colors: ["#0F1115", "#353A48", "#B5717F", "#F0D3D9"] },
  { id: "crimson", name: "Crimson", colors: ["#140809", "#4D1418", "#B3262E", "#F2B8BB"] },
  { id: "coral", name: "Coral", colors: ["#0F0B0B", "#4A2420", "#E0705A", "#F8C9BE"] },
  { id: "terracotta", name: "Terracotta", colors: ["#141110", "#5A2E22", "#C4623F", "#F3BFA6"] },
  { id: "copper", name: "Copper", colors: ["#120D0A", "#4B2C1C", "#B06A3B", "#EFCFB4"] },
  { id: "saffron", name: "Saffron", colors: ["#15110A", "#5C4316", "#C98A1E", "#F5DDA8"] },
  { id: "sand", name: "Sand and ink", colors: ["#121212", "#3D3A35", "#A08C6E", "#E8DCC6"] },
  { id: "graphite", name: "Graphite", colors: ["#0E0F11", "#2A2D33", "#6B7280", "#E5E7EB"] },
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
/** a blended toward b by t (0..1) */
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const rgbOf = (h: string) => hex(h).join(", ");
const lum = (h: string) => {
  const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Readable text colour on top of `bg`: the palette's night or near-white, whichever contrasts more. */
export const textOn = (bg: string, night: string) => (contrast(bg, night) >= contrast(bg, "#F7F9F8") ? night : "#F7F9F8");

export const DANGER_HEX = "#F08A7E";

export type Mode = "dark" | "light";

/** CSS custom properties for globals.css tokens. Light mode tints white with the palette and uses deep as the accent. */
export function cssVars({ colors: [night, deep, mid, light] }: Palette, mode: Mode = "dark"): Record<string, string> {
  if (mode === "light") {
    const fg = mix(night, deep, 0.15);
    const mutedFg = mix(deep, night, 0.35);
    return {
      "--background": mix(light, "#FFFFFF", 0.84),
      "--foreground": fg,
      "--card": mix(light, "#FFFFFF", 0.93),
      "--card-foreground": fg,
      "--popover": mix(light, "#FFFFFF", 0.96),
      "--popover-foreground": fg,
      "--primary": deep,
      "--primary-foreground": mix(light, "#FFFFFF", 0.85),
      "--secondary": mix(light, "#FFFFFF", 0.6),
      "--secondary-foreground": fg,
      "--muted": mix(light, "#FFFFFF", 0.7),
      "--muted-foreground": mutedFg,
      "--accent": mix(light, "#FFFFFF", 0.45),
      "--accent-foreground": deep,
      "--destructive": "#C0392B",
      "--border": night + "1A",
      "--input": night + "24",
      "--ring": mid,
      "--chart-1": deep,
      "--chart-2": mid,
      "--chart-3": light,
      "--chart-4": "#C0392B",
      "--chart-5": mutedFg,
      "color-scheme": "light",
    };
  }
  const fg = mix(light, "#FFFFFF", 0.7);
  const mutedFg = mix(light, night, 0.3);
  return {
    "--background": night,
    "--foreground": fg,
    "--card": mix(night, deep, 0.18),
    "--card-foreground": fg,
    "--popover": mix(night, deep, 0.26),
    "--popover-foreground": fg,
    "--primary": light,
    "--primary-foreground": night,
    "--secondary": mix(night, deep, 0.35),
    "--secondary-foreground": fg,
    "--muted": mix(night, deep, 0.28),
    "--muted-foreground": mutedFg,
    "--accent": mix(night, deep, 0.6),
    "--accent-foreground": light,
    "--destructive": DANGER_HEX,
    "--border": light + "1A",
    "--input": light + "24",
    "--ring": mid,
    "--chart-1": light,
    "--chart-2": mid,
    "--chart-3": deep,
    "--chart-4": DANGER_HEX,
    "--chart-5": mutedFg,
    "color-scheme": "dark",
  };
}

export const PALETTE_KEY = "gramsaathi-palette";
// Runs before React hydrates, so the saved colours show on first paint without a flash.
export const PALETTE_BOOT_SCRIPT =
  `try{var e=document.documentElement,v=JSON.parse(localStorage.getItem("${PALETTE_KEY}-vars"));if(v){for(var k in v)e.style.setProperty(k,v[k]);e.classList.toggle("dark",v["color-scheme"]!=="light")}}catch(x){}`;
