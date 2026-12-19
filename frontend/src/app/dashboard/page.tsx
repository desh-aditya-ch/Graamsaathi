import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";

export const metadata: Metadata = { title: "Panchayat dashboard · Gramsaathi" };

export default function DashboardPage() {
  return (
    <main className="flex-1">
      <Dashboard />
    </main>
  );
}
