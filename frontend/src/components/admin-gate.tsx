"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Logout01Icon, ShieldUserIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { logout, useAdmin } from "@/lib/auth";

const ROLE_LABEL: Record<string, string> = { panchayat_admin: "Panchayat admin" };

// Shows its children only to a logged-in admin; everyone else is sent to /admin.
export function AdminGate({ children }: { children: React.ReactNode }) {
  const admin = useAdmin();
  const router = useRouter();
  useEffect(() => {
    if (admin === null) router.replace(`/admin?next=${encodeURIComponent(window.location.pathname)}`);
  }, [admin, router]);

  if (!admin) return <p className="py-24 text-center text-sm text-muted-foreground">Checking your login…</p>;
  return (
    <>
      <div className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2.5 text-sm">
          <HugeiconsIcon icon={ShieldUserIcon} size={18} strokeWidth={1.7} className="text-primary" />
          <span className="text-muted-foreground">Signed in as</span>
          <span className="font-medium">{admin.email}</span>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{ROLE_LABEL[admin.role] ?? admin.role}</span>
          <Button variant="outline" size="sm" className="ml-auto rounded-full"
            onClick={async () => { await logout(); router.replace("/admin"); }}>
            <HugeiconsIcon icon={Logout01Icon} size={16} strokeWidth={1.8} /> Log out
          </Button>
        </div>
      </div>
      {children}
    </>
  );
}
