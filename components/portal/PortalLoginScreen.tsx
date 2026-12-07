"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChefHat,
  ClipboardList,
  ExternalLink,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { StaffRole } from "@/lib/pms-types";
import type { SessionUser } from "@/lib/portal-auth";
import { ROLE_LANDINGS } from "./PortalShell";
import { portalFetch, storePortalToken } from "./client-session";

const QUICK_ROLES: {
  role: StaffRole;
  title: string;
  person: string;
  access: string;
  icon: typeof ShieldCheck;
}[] = [
  {
    role: "owner",
    title: "Owner / Admin",
    person: "Mahesh Kumar Saini",
    access:
      "Full access: Dashboard, 18-Room Board, Check-In/Out, POS, Kitchen KDS, GST Billing, Tally XML/CSV Export, QR Generator, Menu & Tariffs, Audit Log.",
    icon: ShieldCheck,
  },
  {
    role: "management",
    title: "Management",
    person: "Hotel Manager — Operations",
    access:
      "Operations access: Dashboard, Room Board, Bookings & Check-In/Out, Orders & POS, Housekeeping assignment & monitoring, Billing. No tariffs, staff admin, or Tally export.",
    icon: ClipboardList,
  },
  {
    role: "reception",
    title: "Front Desk & Cashier",
    person: "Front Desk — Reception",
    access:
      "Front-desk access: Room Board, Bookings & Walk-In Check-In, Approve QR Orders, POS, Room Folios & GST Invoices. No analytics or pricing.",
    icon: UserCheck,
  },
  {
    role: "kitchen",
    title: "Kitchen Display (KDS)",
    person: "Rukmani Restro Kitchen",
    access:
      "Strictly restricted: Live cooking tickets only (Start Cooking → Ready). Zero access to billing, room rates, or guest financials.",
    icon: ChefHat,
  },
  {
    role: "housekeeping",
    title: "Housekeeping",
    person: "Housekeeping Team",
    access:
      "Strictly restricted: Cleaning task queue (Start Cleaning → Mark Cleaned), maintenance reporting. No guest, booking, or financial data.",
    icon: Sparkles,
  },
];

export default function PortalLoginScreen({
  onSignedIn,
}: {
  onSignedIn?: (user: SessionUser) => void;
}) {
  const [selectedRole, setSelectedRole] = useState<StaffRole | null>(null);
  const [pin, setPin] = useState("");
  const [loadingRole, setLoadingRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cookieBlockedLanding, setCookieBlockedLanding] = useState<string | null>(null);
  const router = useRouter();

  /** After a successful sign-in, confirm the browser actually stored the session
   *  cookie before navigating. Strict third-party cookie settings (embedded
   *  previews, Safari ITP) can block it — then we offer a first-party new tab. */
  async function verifySessionAndNavigate(landing: string) {
    try {
      const check = await portalFetch("/api/portal/auth", { cache: "no-store" });
      const data = await check.json().catch(() => ({}));
      if (data?.user?.role) {
        // Session is valid (cookie or header token). Hand the user up to the
        // gate via React state — no page navigation needed, so this works
        // inside embedded iframes — then land on the role's home module.
        onSignedIn?.(data.user as SessionUser);
        router.push(landing);
        return;
      }
    } catch {
      /* fall through to cookie-blocked state */
    }
    setCookieBlockedLanding(landing);
    setLoadingRole(null);
  }

  function selectStation(role: StaffRole) {
    setSelectedRole(role);
    setPin("");
    setError(null);
    setCookieBlockedLanding(null);
  }

  async function submitPin(role: StaffRole) {
    if (pin.length !== 4) {
      setError("Enter your 4-digit station PIN.");
      return;
    }
    setError(null);
    setCookieBlockedLanding(null);
    setLoadingRole(role);
    try {
      const res = await portalFetch("/api/portal/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Incorrect PIN. Please try again.");
        setPin("");
        setLoadingRole(null);
        return;
      }
      if (data?.sessionToken) {
        storePortalToken(data.sessionToken);
      }
      await verifySessionAndNavigate(ROLE_LANDINGS[role]);
    } catch {
      setError("Network error while signing in.");
      setLoadingRole(null);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b hairline pb-6">
          <div>
            <p className="font-display text-xs font-semibold uppercase tracking-[0.28em] text-gold-400">
              Rukmani Restro &amp; Hotel · Achrol, Jaipur
            </p>
            <h1 className="mt-1 font-display text-3xl text-sand-50 sm:text-4xl">
              Staff Operations &amp; PMS Portal
            </h1>
          </div>
          <Link
            href="/"
            className="rounded-full border hairline bg-ink-900 px-4 py-2 text-xs font-semibold text-sand-200 hover:bg-ink-800"
          >
            ← Back to Public Website
          </Link>
        </div>

        {cookieBlockedLanding && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-status-reserved/50 bg-status-reserved/10 p-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-status-reserved" />
              <div>
                <p className="text-sm font-semibold text-sand-50">
                  Sign-in succeeded, but your browser blocked the session cookie.
                </p>
                <p className="mt-0.5 text-xs text-sand-200">
                  This happens inside embedded previews with strict third-party cookie
                  blocking. Open the portal in its own browser tab to continue.
                </p>
              </div>
            </div>
            <a
              href={cookieBlockedLanding}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
            >
              Open Portal in New Tab
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        <div className="mt-8">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-gold-400" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-400">
              Select Your Station &amp; Enter Its PIN
            </h2>
          </div>

          {error && (
            <p className="mt-4 rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-3 py-2 text-xs text-status-cleaning">
              {error}
            </p>
          )}

          <div className="mt-4 space-y-4">
            {QUICK_ROLES.map((r) => {
              const Icon = r.icon;
              const busy = loadingRole === r.role;
              const selected = selectedRole === r.role;
              return (
                <div
                  key={r.role}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-ink-900 p-5 transition sm:flex-row sm:items-center ${
                    selected ? "border-gold-500/60" : "hairline"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-gold-400" />
                      <h3 className="font-display text-xl text-sand-50">{r.title}</h3>
                    </div>
                    <p className="text-xs font-semibold text-gold-300">{r.person}</p>
                    <p className="text-xs leading-relaxed text-sand-200">{r.access}</p>
                  </div>

                  {selected ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitPin(r.role);
                      }}
                      className="flex shrink-0 items-center gap-2"
                    >
                      <input
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        autoFocus
                        maxLength={4}
                        value={pin}
                        onChange={(e) =>
                          setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                        }
                        placeholder="PIN"
                        aria-label={`${r.title} 4-digit PIN`}
                        className="w-24 rounded-xl border hairline bg-ink-950 px-3 py-2.5 text-center text-lg font-bold tracking-[0.35em] text-sand-50 placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-sand-300"
                      />
                      <button
                        type="submit"
                        disabled={Boolean(loadingRole) || pin.length !== 4}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] transition hover:bg-gold-600 disabled:opacity-50"
                      >
                        {busy ? "Verifying…" : "Unlock"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(loadingRole)}
                      onClick={() => selectStation(r.role)}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border hairline bg-ink-950 px-5 py-2.5 text-xs font-semibold text-sand-200 transition hover:bg-ink-800 disabled:opacity-50"
                    >
                      Enter as {r.title.split(" ")[0]}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-6 text-[11px] leading-relaxed text-sand-300">
            Every station requires its own 4-digit PIN. Role permissions are enforced
            on the server API — Kitchen stations cannot read billing, tariffs, or guest
            contact data even via direct API requests.
          </p>
        </div>
      </div>
    </div>
  );
}
