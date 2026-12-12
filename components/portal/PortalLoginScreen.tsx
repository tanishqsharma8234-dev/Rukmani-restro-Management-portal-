"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChefHat,
  ClipboardList,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  Lock,
  LockKeyhole,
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
  const [showPin, setShowPin] = useState(false);
  const [loadingRole, setLoadingRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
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
    setShowPin(false);
    setError(null);
    setCookieBlockedLanding(null);
  }

  function rejectPin(message: string) {
    setError(message);
    setPin("");
    setLoadingRole(null);
    setShakeKey((k) => k + 1); // retrigger the shake animation
  }

  async function submitPin(role: StaffRole) {
    if (pin.length !== 4) {
      setError("Enter your 4-digit station PIN.");
      setShakeKey((k) => k + 1);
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
        rejectPin(data.error || "Incorrect PIN. Please try again.");
        return;
      }
      if (data?.sessionToken) {
        storePortalToken(data.sessionToken);
      }
      await verifySessionAndNavigate(ROLE_LANDINGS[role]);
    } catch {
      rejectPin("Network error while signing in.");
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      {/* Component-scoped micro-animations (prefixed pls- — no global CSS touched) */}
      <style>{`
        @keyframes pls-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-7px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(3px); }
        }
        .pls-shake { animation: pls-shake 360ms ease; }
        @keyframes pls-pin-in {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .pls-pin-panel { animation: pls-pin-in 220ms ease; }
        @keyframes pls-card-in {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .pls-card { animation: pls-card-in 320ms ease both; }
        @media (prefers-reduced-motion: reduce) {
          .pls-shake, .pls-pin-panel, .pls-card { animation: none !important; }
        }
      `}</style>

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
            className="rounded-full border hairline bg-ink-900 px-4 py-2 text-xs font-semibold text-sand-200 shadow-[var(--shadow-card)] transition hover:-translate-y-px hover:border-gold-500/50 hover:text-sand-50"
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
              className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] transition hover:bg-gold-600"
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
            <p
              role="alert"
              aria-live="polite"
              className="mt-4 flex items-center gap-2 rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-4 py-2.5 text-xs font-semibold text-status-cleaning"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <div className="mt-5 space-y-4">
            {QUICK_ROLES.map((r, i) => {
              const Icon = r.icon;
              const busy = loadingRole === r.role;
              const selected = selectedRole === r.role;
              return (
                <div
                  key={r.role}
                  style={{ animationDelay: `${i * 55}ms` }}
                  className={`pls-card flex flex-col justify-between gap-5 rounded-[1.25rem] border bg-ink-900 p-5 shadow-[var(--shadow-card)] transition duration-200 sm:flex-row sm:items-center sm:p-6 ${
                    selected
                      ? "border-gold-500/60 shadow-[var(--shadow-lifted)]"
                      : "hairline hover:-translate-y-px hover:border-gold-500/45 hover:shadow-[var(--shadow-lifted)]"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <span
                      className={`mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                        selected
                          ? "border-gold-500/40 bg-gold-500/15"
                          : "border-gold-500/20 bg-gold-500/10"
                      }`}
                    >
                      <Icon className="h-5 w-5 text-gold-400" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display text-xl leading-snug text-sand-50">
                        {r.title}
                      </h3>
                      <p className="text-xs font-semibold uppercase tracking-wide text-gold-300">
                        {r.person}
                      </p>
                      <p className="text-xs leading-relaxed text-sand-200">{r.access}</p>
                    </div>
                  </div>

                  {selected ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitPin(r.role);
                      }}
                      className="pls-pin-panel w-full shrink-0 sm:w-auto"
                    >
                      <label
                        htmlFor={`pin-${r.role}`}
                        className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-sand-300"
                      >
                        <LockKeyhole className="h-3.5 w-3.5 text-gold-400" />
                        Station PIN
                        <span className="font-normal normal-case tracking-normal text-sand-300/80">
                          · 4 digits
                        </span>
                      </label>
                      <div
                        key={shakeKey}
                        className={`flex items-center gap-2.5 ${error && pin.length === 0 ? "pls-shake" : ""}`}
                      >
                        <div className="relative flex-1 sm:w-44 sm:flex-none">
                          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-300" />
                          <input
                            id={`pin-${r.role}`}
                            type={showPin ? "text" : "password"}
                            inputMode="numeric"
                            autoComplete="off"
                            autoFocus
                            maxLength={4}
                            value={pin}
                            disabled={busy}
                            onChange={(e) =>
                              setPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                            }
                            placeholder="••••"
                            aria-label={`${r.title} 4-digit PIN`}
                            className={`h-12 w-full rounded-xl border bg-ink-950 pl-10 pr-10 text-center text-lg font-bold tracking-[0.4em] text-sand-50 shadow-inner transition placeholder:text-sm placeholder:font-normal placeholder:tracking-[0.2em] placeholder:text-sand-300/70 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                              error && pin.length === 0
                                ? "border-status-cleaning/60 focus:border-status-cleaning focus:ring-status-cleaning/25"
                                : "hairline hover:border-ink-600 focus:border-gold-500 focus:ring-gold-500/25"
                            }`}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowPin((v) => !v)}
                            aria-label={showPin ? "Hide PIN" : "Show PIN"}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-sand-300 transition hover:text-gold-400 focus:outline-none focus:ring-2 focus:ring-gold-500/30"
                          >
                            {showPin ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={Boolean(loadingRole) || pin.length !== 4}
                          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-gold-500 px-6 text-sm font-semibold text-[#faf7f2] shadow-[var(--shadow-card)] transition hover:-translate-y-px hover:bg-gold-600 hover:shadow-[var(--shadow-lifted)] focus:outline-none focus:ring-2 focus:ring-gold-500/40 focus:ring-offset-2 focus:ring-offset-ink-900 active:translate-y-0 disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none"
                        >
                          {busy ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Verifying…
                            </>
                          ) : (
                            <>
                              Unlock
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(loadingRole)}
                      onClick={() => selectStation(r.role)}
                      className="group inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-full border hairline bg-ink-950 px-5 py-2.5 text-xs font-semibold text-sand-200 transition hover:border-gold-500/50 hover:text-sand-50 focus:outline-none focus:ring-2 focus:ring-gold-500/30 disabled:opacity-50 sm:self-center"
                    >
                      Enter as {r.title.split(" ")[0]}
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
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
