import type { Metadata } from "next";
import { Track } from "@/components/track";

export const metadata: Metadata = { title: "Track a complaint · Gramsaathi" };

export default function TrackPage() {
  return (
    <main className="flex-1">
      <Track />
    </main>
  );
}
