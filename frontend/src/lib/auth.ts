"use client";
// Panchayat admin session. Only staff log in; the cookie is HttpOnly, so we ask the backend who we are.
import { useCallback, useEffect, useState } from "react";

export type Admin = { email: string; role: string };
const EVENT = "gs-auth-changed";   // tells the navbar to re-check after login/logout

export async function fetchAdmin(): Promise<Admin | null> {
  try {
    const r = await fetch("/api/auth/me", { cache: "no-store" });
    if (!r.ok) return null;
    return ((await r.json()) as { user: Admin | null }).user;
  } catch { return null; }
}

export async function login(email: string, password: string): Promise<Admin> {
  const r = await fetch("/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
  });
  const data = (await r.json().catch(() => ({}))) as { user?: Admin; error?: string };
  if (!r.ok || !data.user) throw new Error(data.error || "Could not log in. Is the backend running?");
  window.dispatchEvent(new Event(EVENT));
  return data.user;
}

export async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.dispatchEvent(new Event(EVENT));
}

/** undefined = still checking, null = not logged in. */
export function useAdmin(): Admin | null | undefined {
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined);
  const check = useCallback(() => { fetchAdmin().then(setAdmin); }, []);
  useEffect(() => {
    check();
    window.addEventListener(EVENT, check);
    return () => window.removeEventListener(EVENT, check);
  }, [check]);
  return admin;
}
