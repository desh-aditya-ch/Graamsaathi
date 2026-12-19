import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard";
import { AdminGate } from "@/components/admin-gate";

export const metadata: Metadata = { title: "Panchayat dashboard · Gramsaathi" };

export default function DashboardPage() {
  return (
    <main className="flex-1">
      <AdminGate>
        <Dashboard />
      </AdminGate>
    </main>
  );
}
