"use client";
import { ACCENT, ACCENT_ON, useScheme } from "@/lib/theme";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import GooeyNav from "@/components/GooeyNav";
import { useAdmin } from "@/lib/auth";

const PUBLIC_LINKS = [
  { href: "/", label: "Home" },
  { href: "/kiosk", label: "Kiosk" },
  { href: "/call", label: "Call Gramsaathi" },
  { href: "/track", label: "Track complaint" },
];

export function SiteNav() {
  const path = usePathname();
  const router = useRouter();
  const scheme = useScheme();
  const admin = useAdmin();
  // Last item: "Admin login" for everyone; it becomes "Dashboard" once a panchayat admin is logged in.
  const LINKS = [...PUBLIC_LINKS, admin ? { href: "/dashboard", label: "Dashboard" } : { href: "/admin", label: "Admin login" }];
  const onAdmin = path === "/admin" || path === "/dashboard";
  const active = onAdmin ? LINKS.length - 1 : Math.max(0, LINKS.findIndex((l) => l.href === path));
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/80 backdrop-blur-xl print:hidden">
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold">
          <span className="grid size-8 place-items-center rounded-[10px] bg-primary text-base text-primary-foreground">म</span>
          <span className="text-lg tracking-tight">GRAMSAATHI</span>
        </Link>
        <div className="ml-auto hidden md:block">
          <GooeyNav
            items={LINKS.map((l) => ({ label: l.label }))}
            activeIndex={active}
            onChange={(i) => router.push(LINKS[i].href)}
            color={ACCENT[scheme]}
            activeTextColor={ACCENT_ON}
            size="sm"
            theme={scheme}
          />
        </div>
        <div className="ml-auto flex gap-0.5 text-sm md:hidden">
          {LINKS.slice(1).map((l) => (
            <Link key={l.href} href={l.href} className={path === l.href || (onAdmin && l === LINKS[LINKS.length - 1]) ? "rounded-full bg-primary px-2.5 py-1 text-primary-foreground" : "px-2 py-1 text-muted-foreground"}>{l.label.split(" ")[0]}</Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
