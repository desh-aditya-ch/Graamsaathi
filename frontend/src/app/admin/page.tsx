import type { Metadata } from "next";
import { AdminLogin } from "@/components/admin-login";

export const metadata: Metadata = { title: "Admin login · Gramsaathi" };

export default function AdminPage() {
  return (
    <main className="flex-1">
      <AdminLogin />
    </main>
  );
}
