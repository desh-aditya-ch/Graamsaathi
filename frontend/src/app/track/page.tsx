import type { Metadata } from "next";
import { Track } from "@/components/track";
import { CallMe } from "@/components/call-me";

export const metadata: Metadata = { title: "Track a complaint · Gramsaathi" };

export default function TrackPage() {
  return (
    <main className="flex-1">
      <Track />
      <div className="mx-auto w-full max-w-4xl px-5 pb-16">
        <CallMe />
      </div>
    </main>
  );
}
