"use client";
import Link from "next/link";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Mic01Icon, ScanIcon, CheckListIcon, PrinterIcon, VolumeHighIcon, UserGroupIcon, RepeatIcon, QrCodeIcon,
  ShieldUserIcon, UserCheck01Icon, RotateLeft01Icon, Megaphone01Icon, TractorIcon, ElderIcon, StudentIcon, ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import SplitText from "@/components/SplitText";
import RotatingText from "@/components/RotatingText";
import ScrollReveal from "@/components/ScrollReveal";
import BlurText from "@/components/BlurText";
import MagicBento from "@/components/MagicBento";
import ScrollStack, { ScrollStackItem } from "@/components/ScrollStack";
import LogoLoop from "@/components/LogoLoop";
import TiltedCard from "@/components/TiltedCard";
import AnimatedContent from "@/components/AnimatedContent";
import Magnet from "@/components/Magnet";
import ClickSpark from "@/components/ClickSpark";
import GradualBlur from "@/components/GradualBlur";
import { LiveStats } from "@/components/live-stats";
import { Visual } from "@/components/visual";
import { ACCENT, ACCENT_RGB, useScheme } from "@/lib/theme";

const Icon = ({ icon, className }: { icon: IconSvgElement; className?: string }) =>
  <HugeiconsIcon icon={icon} size={22} strokeWidth={1.6} className={className} />;

function PrimaryCta({ href, children }: { href: string; children: React.ReactNode }) {
  const scheme = useScheme();
  return (
    <ClickSpark sparkColor={ACCENT[scheme]} sparkCount={8} sparkRadius={22} className="!h-auto !w-auto inline-block">
      <Magnet magnetStrength={6} maxOffset={8}>
        <Link href={href}
          className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-[15px] font-medium text-primary-foreground shadow-[0_8px_24px_-8px_color-mix(in_oklab,var(--primary)_60%,transparent)] transition active:scale-[0.98]">
          {children}<Icon icon={ArrowRight01Icon} />
        </Link>
      </Magnet>
    </ClickSpark>
  );
}

const ACCESS = [
  { icon: Mic01Icon, title: "Voice first", body: "Gramsaathi speaks first and listens. Nobody has to read a screen or type a word." },
  { icon: TractorIcon, title: "Pictures when words are hard", body: "Farmer, widow, student, worker: tap a picture instead of answering out loud." },
  { icon: RepeatIcon, title: "Every key answer read back", body: "Age, income and family details are repeated for a simple yes or no before anything is decided." },
  { icon: UserGroupIcon, title: "A volunteer beside them", body: "Runs on a shared tablet at the panchayat or CSC. A trained volunteer starts the session and holds the cards." },
  { icon: VolumeHighIcon, title: "The answer, spoken and printed", body: "The plan is read aloud, printed, and sent to WhatsApp so a son or daughter can read it later." },
];

const SCHEMES = ["PM-KISAN", "Old Age Pension", "Widow Pension", "Ayushman Bharat", "PM Ujjwala", "PMAY-G Housing",
  "MGNREGA Job Card", "PM Fasal Bima", "Matru Vandana", "NTR Bharosa", "Amma Vodi", "Post-matric Scholarship", "Disability Pension"];

const FEATURES = [
  { icon: CheckListIcon, label: "Rules engine", title: "Eligibility decided by rules", body: "Every scheme gets a match score, the facts still missing, and the exact rule that ruled it out. The AI never decides." },
  { icon: RotateLeft01Icon, label: "Privacy", title: "Remembers returning families", body: "Scan the same Aadhaar next week and earlier answers come back. Only a salted hash is stored." },
  { icon: Megaphone01Icon, label: "Voice", title: "Complaints by voice", body: "“They asked for ₹500.” Gramsaathi files a ticket mid-conversation and keeps going." },
  { icon: QrCodeIcon, label: "Delivery", title: "Slip on WhatsApp", body: "Scan a QR with any phone and the slip opens in WhatsApp. No app, no signup." },
  { icon: ShieldUserIcon, label: "Integrity", title: "Agent and fraud flags", body: "Coached answers, mismatched documents and one Aadhaar used all day are flagged for the officer." },
  { icon: UserCheck01Icon, label: "Camera", title: "Live person check", body: "Three frames confirm a real person is present, not a photo. No face recognition." },
];

function BentoArt({ i }: { i: number }) {
  const chip = "rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground";
  if (i === 0) return (
    <div className="grid w-full gap-2.5 px-2 text-xs">
      {[["Widow Pension", 100], ["Old Age Pension", 100], ["PM-KISAN", 67], ["PM Ujjwala", 40]].map(([n, p]) => (
        <div key={n} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3">
          <span className="truncate text-muted-foreground">{n}</span>
          <span className="h-1 rounded-full bg-primary" style={{ width: `${p}%` }} />
          <span className="text-right tabular-nums">{p}%</span>
        </div>
      ))}
    </div>);
  if (i === 1) return <span className={chip}>Welcome back. 11 answers restored</span>;
  if (i === 2) return <span className={chip}>GRV-7Q2KX9 filed</span>;
  if (i === 3) return <HugeiconsIcon icon={QrCodeIcon} size={64} strokeWidth={1.2} className="text-primary" />;
  if (i === 4) return (
    <div className="flex flex-wrap justify-center gap-2">
      {["Answer changed 3 times", "Name differs on passbook", "Same Aadhaar 21 times today"].map((f) =>
        <span key={f} className="rounded-full bg-destructive/12 px-3 py-1 text-xs text-destructive">{f}</span>)}
    </div>);
  return <span className={chip}>3 frames, movement found</span>;
}

export default function Home() {
  const scheme = useScheme();
  return (
    <main className="flex-1">
      {/* Hero: asymmetric split, real photo on the right */}
      <section className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-7xl items-center gap-12 px-5 py-12 lg:grid-cols-[1.1fr_.9fr] lg:py-16">
        <div>
          <SplitText tag="h1" text="Every scheme a family is owed, asked in their own language."
            className="max-w-[16ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl"
            textAlign="left" splitType="words" effect="rise" trigger="load" delay={45} />
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-muted-foreground">
            Gramsaathi listens in{" "}
            <RotatingText texts={["తెలుగు", "हिन्दी", "தமிழ்", "ಕನ್ನಡ", "मराठी", "English"]} rotationInterval={2200}
              mainClassName="inline-flex overflow-hidden align-baseline rounded-md bg-accent px-2 font-medium text-accent-foreground" />{" "}
            and prints what to apply for, where, and with which documents.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <PrimaryCta href="/kiosk">Start a session</PrimaryCta>
            <Link href="/dashboard" className="text-[15px] font-medium underline-offset-4 hover:underline">Panchayat dashboard</Link>
          </div>
        </div>
        <AnimatedContent distance={40} duration={1} delay={0.15} className="mx-auto w-full max-w-md lg:max-w-none">
          <TiltedCard rotateAmplitude={5} scaleOnHover={1.02} glare={0.12} radius={24} containerWidth="100%" containerHeight="min(70dvh, 620px)" imageWidth="min(100%, 496px)" imageHeight="min(70dvh, 620px)">
            <Visual src="/visuals/hero-kiosk.jpg" alt="An elderly woman answering Gramsaathi's questions at a panchayat office, with a volunteer beside her"
              className="size-full rounded-3xl" />
          </TiltedCard>
        </AnimatedContent>
      </section>

      {/* Proof strip: schemes covered + live numbers */}
      <section className="border-y border-border bg-card/60 py-14">
        <div className="mx-auto max-w-7xl px-5">
          <LiveStats />
        </div>
        <div className="mt-12">
          <LogoLoop ariaLabel="Schemes Gramsaathi checks"
            logos={SCHEMES.map((n) => ({ node: <span className="whitespace-nowrap text-lg font-medium text-muted-foreground">{n}</span>, title: n }))}
            speed={40} gap={48} logoHeight={28} fadeOut fadeOutColor="var(--background)" pauseOnHover />
        </div>
      </section>

      {/* Manifesto */}
      <section className="mx-auto max-w-4xl px-5 py-28 md:py-36">
        <ScrollReveal baseOpacity={0.12} enableBlur blurStrength={4} textClassName="text-3xl font-medium leading-snug tracking-tight md:text-[2.6rem]">
          Crores of rupees in pensions, scholarships and rations go unclaimed every year. Families are not ineligible.
          The forms are in the wrong language, the rules are hidden, and an agent charges five hundred rupees to explain them.
        </ScrollReveal>
      </section>

      {/* Accessibility: the answer to "how does someone who cannot read use this?" */}
      <section className="mx-auto grid max-w-7xl gap-12 px-5 pb-28 lg:grid-cols-2 lg:gap-20">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <BlurText text="No reading. No typing. No smartphone." className="text-4xl font-semibold tracking-tight md:text-5xl" animateBy="words" delay={80} />
          <p className="mt-5 max-w-md leading-relaxed text-muted-foreground">
            Gramsaathi is not an app people have to learn. The technology adapts to the family, not the other way round.
          </p>
          <Visual src="/visuals/family.jpg" alt="A family of five sitting on the steps of their house at dusk" className="mt-10 aspect-[16/10] w-full" />
        </div>
        <ul className="space-y-12 lg:pt-4">
          {ACCESS.map((a, i) => (
            <AnimatedContent key={a.title} distance={30} duration={0.8} delay={i * 0.05} threshold={0.2}>
              <li className="flex gap-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-accent-foreground"><Icon icon={a.icon} /></span>
                <div>
                  <h3 className="text-xl font-semibold tracking-tight">{a.title}</h3>
                  <p className="mt-1.5 max-w-md leading-relaxed text-muted-foreground">{a.body}</p>
                </div>
              </li>
            </AnimatedContent>
          ))}
          <li className="flex flex-wrap gap-3 pl-[4.25rem]">
            {[[TractorIcon, "రైతు"], [ElderIcon, "వృద్ధులు"], [StudentIcon, "విద్యార్థి"], [UserGroupIcon, "కుటుంబం"]].map(([ic, t]) => (
              <span key={t as string} className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm">
                <Icon icon={ic as IconSvgElement} className="text-primary" />{t as string}
              </span>
            ))}
          </li>
        </ul>
      </section>

      {/* How it works: sticky stack, each step with its own kind of visual */}
      <section className="bg-card/60 py-28">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="mb-14 text-4xl font-semibold tracking-tight md:text-5xl">Four minutes at the panchayat</h2>
          <ScrollStack useWindowScroll itemDistance={60} itemStackDistance={22} baseScale={0.92} className="!h-auto">
            {[
              { icon: Mic01Icon, title: "Speak", body: "The family answers simple questions, one at a time, in their own language.",
                art: <p className="text-3xl font-medium leading-snug md:text-4xl">మీ వయస్సు ఎంత అండి?<br /><span className="text-muted-foreground">आपके पास राशन कार्ड है?</span></p> },
              { icon: ScanIcon, title: "Scan", body: "Aadhaar, passbook, PAN or ration card go under the camera. Names and dates are compared across every card.",
                art: <Visual src="/visuals/document-scan.jpg" alt="Hands holding an ID card and a passbook to a tablet camera" className="aspect-[4/3] w-full" /> },
              { icon: CheckListIcon, title: "Match", body: "A rules engine checks every central and state scheme and says exactly what is still missing.",
                art: <pre className="overflow-x-auto rounded-2xl bg-muted p-5 font-mono text-sm leading-relaxed">{"age >= 60        met\nhousehold_bpl     met\n\nIndira Gandhi Old Age Pension\nlikely eligible, apply at block office"}</pre> },
              { icon: PrinterIcon, title: "Slip", body: "A Haq Parchi lists the schemes, the office, the documents to carry and what to fix first.",
                art: <Visual src="/visuals/haq-parchi.jpg" alt="A printed Haq Parchi slip in a woman's hand" className="aspect-[4/3] w-full" /> },
            ].map((s) => (
              <ScrollStackItem key={s.title} itemClassName="!h-auto min-h-80 border border-border !bg-card shadow-[0_20px_60px_-30px_color-mix(in_oklab,var(--foreground)_35%,transparent)]">
                <div className="grid items-center gap-8 md:grid-cols-2">
                  <div>
                    <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Icon icon={s.icon} /></span>
                    <h3 className="mt-6 text-3xl font-semibold tracking-tight">{s.title}</h3>
                    <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">{s.body}</p>
                  </div>
                  {s.art}
                </div>
              </ScrollStackItem>
            ))}
          </ScrollStack>
        </div>
      </section>

      {/* Features bento */}
      <section className="mx-auto max-w-7xl px-5 py-28">
        <h2 className="max-w-2xl text-4xl font-semibold tracking-tight md:text-5xl">Built for the family, trusted by the officer</h2>
        <div className="mt-12">
          <MagicBento columns={3} theme={scheme} glowColor={ACCENT_RGB[scheme]} enableStars={false} enableTilt={false}
            items={FEATURES.map((f, i) => ({
              label: f.label, title: f.title, description: f.body,
              icon: <Icon icon={f.icon} className="text-primary" />, visual: <BentoArt i={i} />,
              colSpan: i === 0 || i === 4 ? 2 : 1,
            }))} />
        </div>
      </section>

      {/* Officer view: wide photo, text below */}
      <section className="mx-auto max-w-7xl px-5 pb-28">
        <Visual src="/visuals/officer.jpg" alt="A panchayat officer reviewing the dashboard" className="aspect-[21/9] w-full" />
        <div className="mt-10 grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <h2 className="max-w-xl text-3xl font-semibold tracking-tight md:text-4xl">The panchayat sees what is blocking families</h2>
            <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">
              Missing certificates, name mismatches and bribe demands add up on one screen, with a suggested fix such as a certificate camp.
              Groups smaller than five families are hidden.
            </p>
          </div>
          <Link href="/dashboard" className="inline-flex h-12 items-center gap-2 whitespace-nowrap rounded-full border border-border px-6 text-[15px] font-medium transition hover:bg-secondary active:scale-[0.98]">
            Panchayat dashboard <Icon icon={ArrowRight01Icon} />
          </Link>
        </div>
      </section>

      {/* Closing */}
      <section className="border-t border-border">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-7 px-5 py-28 text-center">
          <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">Try it the way a grandmother would.</h2>
          <p className="max-w-md leading-relaxed text-muted-foreground">Pick a language, answer out loud, show a card, and take home the slip.</p>
          <PrimaryCta href="/kiosk">Start a session</PrimaryCta>
        </div>
      </section>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground print:hidden">
        Schemes never need an agent. Ask at the office before paying anyone.
      </footer>
      <GradualBlur target="page" position="bottom" height="4rem" strength={1.2} />
    </main>
  );
}
