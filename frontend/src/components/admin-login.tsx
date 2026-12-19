"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ShieldUserIcon, ViewIcon, ViewOffSlashIcon, Login01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAdmin, login } from "@/lib/auth";

// Where to go after login: ?next=/something on this site, else the dashboard.
function nextPath(): string {
  const n = new URLSearchParams(window.location.search).get("next") || "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}

export function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Already logged in? Go straight to the dashboard.
  useEffect(() => { fetchAdmin().then((a) => { if (a) router.replace(nextPath()); }); }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await login(email, password); router.replace(nextPath()); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-5 py-16 md:py-24">
      <div className="rounded-3xl border border-border bg-card p-8 shadow-sm">
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <HugeiconsIcon icon={ShieldUserIcon} size={26} strokeWidth={1.7} />
        </span>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">Panchayat admin login</h1>
        <p className="mt-2 text-sm text-muted-foreground">For panchayat staff only. Opens the panchayat dashboard.</p>

        <form onSubmit={submit} className="mt-8 grid gap-4" noValidate>
          <label className="grid gap-1.5 text-sm font-medium">
            Email
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required
              autoFocus placeholder="you@panchayat.gov.in" className="h-12 rounded-xl px-4 text-base" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Password
            <span className="relative">
              <Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password" required className="h-12 rounded-xl pl-4 pr-12 text-base" />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground hover:text-foreground">
                <HugeiconsIcon icon={show ? ViewOffSlashIcon : ViewIcon} size={20} strokeWidth={1.7} />
              </button>
            </span>
          </label>
          {err && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{err}</p>}
          <Button type="submit" size="lg" disabled={busy || !email || !password} className="mt-2 h-12 rounded-full text-base">
            <HugeiconsIcon icon={Login01Icon} size={18} strokeWidth={1.8} /> {busy ? "Logging in…" : "Log in"}
          </Button>
        </form>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Villagers don&apos;t need an account. Use the <Link href="/kiosk" className="underline underline-offset-4">kiosk</Link> or{" "}
        <Link href="/track" className="underline underline-offset-4">track a complaint</Link>.
      </p>
    </div>
  );
}
