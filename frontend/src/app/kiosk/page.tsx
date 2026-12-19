import type { Metadata } from "next";
import { Kiosk } from "@/components/kiosk/kiosk";

export const metadata: Metadata = { title: "Kiosk · Gramsaathi" };

export default function KioskPage() {
  return (
    <main className="flex-1">
      <Kiosk />
    </main>
  );
}
