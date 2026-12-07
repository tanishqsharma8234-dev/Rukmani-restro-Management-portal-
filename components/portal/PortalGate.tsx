"use client";

import { useEffect, useState } from "react";
import PortalLoginScreen from "./PortalLoginScreen";
import PortalShell from "./PortalShell";
import { portalFetch } from "./client-session";
import type { SessionUser } from "@/lib/portal-auth";

/**
 * Client-side auth gate for the whole (portal) route group.
 *
 * The session check happens against /api/portal/auth, which accepts the
 * httpOnly cookie OR the header-carried token (embedded previews with
 * strict third-party cookie blocking). Until the check resolves, a neutral
 * loading screen is shown — protected pages never mount for signed-out users,
 * and all operational data remains enforced by the server APIs regardless.
 */
export default function PortalGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await portalFetch("/api/portal/auth", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setUser(data?.user ?? null);
          setChecking(false);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
          setChecking(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (checking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ink-950 px-4 text-center">
        <p className="font-display text-xs font-semibold uppercase tracking-[0.28em] text-gold-400">
          Rukmani Restro &amp; Hotel
        </p>
        <p className="mt-2 font-display text-2xl text-sand-50">
          Opening Staff Portal…
        </p>
        <p className="mt-2 text-xs text-sand-300">Verifying your station session</p>
      </div>
    );
  }

  if (!user) {
    return <PortalLoginScreen onSignedIn={(u) => setUser(u)} />;
  }

  return (
    <PortalShell
      user={user}
      onUserChange={(u) => setUser(u)}
      onSignOut={() => setUser(null)}
    >
      {children}
    </PortalShell>
  );
}
