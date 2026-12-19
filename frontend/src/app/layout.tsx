import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Noto_Sans_Telugu, Noto_Sans_Devanagari, Noto_Sans_Tamil, Noto_Sans_Kannada } from "next/font/google";
import { SiteNav } from "@/components/site-nav";
import { PalettePicker } from "@/components/palette-picker";
import { PALETTE_BOOT_SCRIPT } from "@/lib/palettes";
import "./globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Indian scripts: the browser falls back to these per glyph, so Telugu/Hindi text renders properly everywhere.
const te = Noto_Sans_Telugu({ variable: "--font-te", subsets: ["telugu"] });
const hi = Noto_Sans_Devanagari({ variable: "--font-hi", subsets: ["devanagari"] });
const ta = Noto_Sans_Tamil({ variable: "--font-ta", subsets: ["tamil"] });
const kn = Noto_Sans_Kannada({ variable: "--font-kn", subsets: ["kannada"] });

export const metadata: Metadata = {
  title: "Gramsaathi: welfare rights in your own language",
  description:
    "A voice kiosk for gram panchayats. It asks a family a few questions in their language, checks their documents, and prints the schemes they can apply for.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const fonts = [sans, mono, te, hi, ta, kn].map((f) => f.variable).join(" ");
  return (
    <html lang="en" suppressHydrationWarning className={`dark ${fonts} h-full antialiased`}
      style={{ ["--font-sans" as string]: "var(--font-geist), var(--font-te), var(--font-hi), var(--font-ta), var(--font-kn), system-ui, sans-serif" }}>
      <body className="flex min-h-full flex-col">
        <SiteNav />
        {children}
        <PalettePicker />
        <Script id="palette-boot" strategy="beforeInteractive">{PALETTE_BOOT_SCRIPT}</Script>
      </body>
    </html>
  );
}
