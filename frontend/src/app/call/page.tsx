import type { Metadata } from "next";
import { CallMe } from "@/components/call-me";

export const metadata: Metadata = { title: "Call Gramsaathi · Gramsaathi" };

const STEPS = [
  ["Pick your language", "Telugu, Hindi, English, Tamil and more. Gramsaathi speaks only that language on the call."],
  ["Press Call me", "Your phone rings in a few seconds. Gramsaathi asks a few simple questions about your family."],
  ["Hear your schemes", "She tells you which schemes you can get, the documents to carry and where to apply."],
  ["Get a reminder", "Say yes and Gramsaathi calls you again later to remind you to apply."],
];

export default function CallPage() {
  return (
    <main className="flex-1">
      <div className="mx-auto w-full max-w-4xl px-5 py-12">
        <h1 className="text-4xl font-semibold tracking-tight">Call Gramsaathi</h1>
        <p className="mt-3 text-lg text-muted-foreground">No smartphone or kiosk needed. Gramsaathi calls you and talks in your language.</p>
        <CallMe className="mt-8" standalone />
        <ol className="mt-10 grid gap-4 sm:grid-cols-2">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="rounded-2xl bg-muted/60 p-5">
              <p className="text-sm font-medium text-muted-foreground">Step {i + 1}</p>
              <p className="mt-1 font-semibold">{t}</p>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
