"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BedDouble,
  ChefHat,
  ClipboardCheck,
  ExternalLink,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  QrCode,
  Receipt,
  Settings,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/portal-auth";
import { clearPortalToken, portalFetch, storePortalToken } from "./client-session";
import StationSwitcher from "./StationSwitcher";
import type { StaffRole } from "@/lib/pms-types";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: StaffRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/portal",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["owner", "management"],
  },
  {
    href: "/portal/rooms",
    label: "Room Board (18)",
    icon: BedDouble,
    roles: ["owner", "management", "reception"],
  },
  {
    href: "/portal/check-in",
    label: "Bookings & Check-In",
    icon: ClipboardCheck,
    roles: ["owner", "management", "reception"],
  },
  {
    href: "/portal/reception",
    label: "Orders & POS",
    icon: UtensilsCrossed,
    roles: ["owner", "management", "reception"],
  },
  {
    href: "/portal/kitchen",
    label: "Kitchen Display",
    icon: ChefHat,
    roles: ["owner", "management", "reception", "kitchen"],
  },
  {
    href: "/portal/housekeeping",
    label: "Housekeeping",
    icon: Sparkles,
    roles: ["owner", "management", "reception", "housekeeping"],
  },
  {
    href: "/portal/billing",
    label: "Billing & Tally",
    icon: Receipt,
    roles: ["owner", "management", "reception"],
  },
  {
    href: "/portal/qr-codes",
    label: "QR Standees",
    icon: QrCode,
    roles: ["owner", "management", "reception"],
  },
  {
    href: "/portal/settings",
    label: "Settings & Inbox",
    icon: Settings,
    roles: ["owner", "management"],
  },
];

/** Where each role lands after login / role switch. */
export const ROLE_LANDINGS: Record<StaffRole, string> = {
  owner: "/portal",
  management: "/portal",
  reception: "/portal/check-in",
  kitchen: "/portal/kitchen",
  housekeeping: "/portal/housekeeping",
};

const WEBSITE_URL =
  process.env.NEXT_PUBLIC_WEBSITE_URL || "https://www.rukmanirestro.com";

export default function PortalShell({
  user,
  onUserChange,
  onSignOut,
  children,
}: {
  user: SessionUser;
  onUserChange?: (next: SessionUser) => void;
  onSignOut?: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<StaffRole | null>(null);
  const [stationFading, setStationFading] = useState(false);
  // Station switching requires the TARGET station's PIN (restored auth).
  const [pinPromptRole, setPinPromptRole] = useState<StaffRole | null>(null);
  const [stationPin, setStationPin] = useState("");
  const [switchError, setSwitchError] = useState<string | null>(null);

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  // Route guard: a signed-in role may only open its own permitted modules.
  // Data is ALSO stripped server-side — this just keeps the UI honest.
  useEffect(() => {
    const match = NAV_ITEMS.filter((item) =>
      item.href === "/portal" ? pathname === "/portal" : pathname.startsWith(item.href)
    ).sort((a, b) => b.href.length - a.href.length)[0];
    if (match && !match.roles.includes(user.role)) {
      router.replace(ROLE_LANDINGS[user.role]);
    }
  }, [pathname, user.role, router]);

  // When the new station's route has mounted, lift the exit veil — the
  // template's page-enter animation floats the new dashboard forward.
  useEffect(() => {
    const t = setTimeout(() => setStationFading(false), 0);
    return () => clearTimeout(t);
  }, [pathname]);

  async function handleSwitchRole(
    nextRole: StaffRole,
    pin: string
  ): Promise<boolean> {
    if (nextRole === user.role) return false;
    setSwitchingRole(nextRole);
    const res = await portalFetch("/api/portal/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole, pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.sessionToken) {
      storePortalToken(data.sessionToken);
    }
    setSwitchingRole(null);
    if (res.ok && data?.user) {
      // Update session in React state, then soft-navigate (works in iframes).
      onUserChange?.(data.user as SessionUser);
      router.push(ROLE_LANDINGS[nextRole]);
      return true;
    }
    return false;
  }

  // Animated station switch, now PIN-gated: selecting a station opens a PIN
  // prompt for that station; only after the server verifies the PIN does the
  // panel collapse → dashboard recede → authenticated role swap → new
  // dashboard float forward via the portal template. No page reload anywhere.
  function handleStationSelect(nextRole: StaffRole) {
    if (nextRole === user.role || switchingRole) return;
    setSwitchError(null);
    setStationPin("");
    setPinPromptRole(nextRole);
  }

  async function confirmStationSwitch() {
    const nextRole = pinPromptRole;
    if (!nextRole || stationPin.length !== 4) return;
    const sameRoute = ROLE_LANDINGS[nextRole] === pathname;
    const ok = await handleSwitchRole(nextRole, stationPin);
    if (!ok) {
      setSwitchError("Incorrect PIN for that station. Please try again.");
      setStationPin("");
      return;
    }
    setPinPromptRole(null);
    setStationPin("");
    setSwitchError(null);
    setStationFading(true);
    // Same-route swaps (e.g. Owner↔Management share /portal) never fire a
    // pathname change, so lift the veil manually after a beat.
    if (sameRoute) {
      setTimeout(() => setStationFading(false), 320);
    }
  }

  async function handleSignOut() {
    await portalFetch("/api/portal/auth", { method: "DELETE" }).catch(() => {});
    clearPortalToken();
    // Clear the session in the gate's React state — no page navigation, so it
    // works inside embedded iframes where top/iframe navigation is restricted.
    onSignOut?.();
  }

  return (
    <div className="flex min-h-screen bg-ink-950">
      {/* Desktop Sidebar */}
      <aside className="relative z-[60] hidden w-64 shrink-0 flex-col border-r hairline bg-ink-900 lg:flex print:hidden">
        <div className="border-b hairline px-5 py-5">
          <Link href="/portal" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-500 font-display text-lg font-bold text-[#faf7f2] shadow-xs">
              R
            </span>
            <span>
              <span className="block font-display text-lg font-semibold tracking-[0.16em] text-sand-50">
                RUKMANI
              </span>
              <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-400">
                PMS &amp; Restro Operations
              </span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Portal Navigation">
          {allowedNav.map((item) => {
            const active =
              item.href === "/portal"
                ? pathname === "/portal"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-gold-500 text-[#faf7f2] shadow-sm"
                    : "text-sand-200 hover:bg-ink-800 hover:text-sand-50"
                }`}
              >
                <item.icon
                  className={`h-4 w-4 ${active ? "text-[#faf7f2]" : "text-gold-400"}`}
                  aria-hidden
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t hairline px-4 py-4">
          <Link
            href="/order/T3"
            target="_blank"
            className="flex items-center justify-between rounded-xl border hairline bg-ink-950 px-3 py-2 text-xs font-medium text-sand-200 hover:border-gold-500"
          >
            <span>Customer QR Demo (T3)</span>
            <ExternalLink className="h-3.5 w-3.5 text-gold-400" />
          </Link>
          <a
            href={WEBSITE_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border hairline bg-ink-950 px-3 py-2 text-xs font-medium text-sand-200 hover:border-gold-500"
          >
            <span>Public Website ↗</span>
            <ExternalLink className="h-3.5 w-3.5 text-gold-400" />
          </a>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-sand-300 hover:bg-ink-800 hover:text-sand-50"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Sign Out ({user.role.toUpperCase()})
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col border-r hairline bg-ink-900">
            <div className="flex items-center justify-between border-b hairline px-5 py-4">
              <div>
                <p className="font-display text-base font-semibold tracking-[0.16em] text-sand-50">
                  RUKMANI
                </p>
                <p className="text-[10px] uppercase tracking-[0.2em] text-gold-400">
                  Management Portal
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-sand-200 hover:bg-ink-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4">
              {allowedNav.map((item) => {
                const active =
                  item.href === "/portal"
                    ? pathname === "/portal"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-gold-500 text-[#faf7f2]"
                        : "text-sand-200 hover:bg-ink-800"
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t hairline p-4">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center gap-2 text-xs font-semibold text-sand-200"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b hairline bg-ink-950/95 px-4 py-3 backdrop-blur-md sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border hairline bg-ink-900 p-2 text-sand-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="font-display text-base text-sand-50 sm:text-lg">
                Rukmani Restro &amp; Hotel — Operations
              </p>
              <p className="text-xs text-sand-300">
                Signed in as <strong className="text-sand-100">{user.fullName}</strong>
              </p>
            </div>
          </div>

          {/* Animated Station Switcher — one station active at a time;
              role swap stays fully authenticated & server-enforced */}
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-sand-300 sm:inline">
              Switch Station:
            </span>
            <StationSwitcher
              current={user.role}
              busy={Boolean(switchingRole)}
              onSwitch={handleStationSelect}
            />
          </div>
        </header>

        <main
          className={`flex-1 p-4 transition-all duration-300 ease-out sm:p-6 lg:p-8 print:p-0 ${
            stationFading || switchingRole
              ? "pointer-events-none translate-y-2 scale-[0.985] opacity-0"
              : ""
          }`}
        >
          {children}
        </main>
      </div>

      {/* STATION SWITCH PIN GATE — switching stations requires the target
          station's 4-digit PIN, verified by the server before the swap. */}
      {pinPromptRole && (
        <div
          className="modal-veil fixed inset-0 z-[70] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPinPromptRole(null);
              setStationPin("");
              setSwitchError(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Station PIN required"
            className="modal-panel w-full max-w-sm rounded-3xl border border-gold-500/25 bg-ink-950 p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-gold-400">
                  <Lock className="h-3.5 w-3.5" /> Switch Station
                </p>
                <h2 className="mt-1 font-display text-2xl text-sand-50">
                  Enter {pinPromptRole.charAt(0).toUpperCase() + pinPromptRole.slice(1)} PIN
                </h2>
                <p className="mt-1 text-xs text-sand-200">
                  Each station is protected by its own 4-digit PIN.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinPromptRole(null);
                  setStationPin("");
                  setSwitchError(null);
                }}
                className="rounded-full border hairline bg-ink-900 p-2 text-sand-200 hover:bg-ink-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void confirmStationSwitch();
              }}
              className="mt-5 space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                maxLength={4}
                value={stationPin}
                onChange={(e) =>
                  setStationPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="PIN"
                aria-label="Station 4-digit PIN"
                className="w-full rounded-xl border hairline bg-ink-900 px-3 py-3 text-center text-xl font-bold tracking-[0.45em] text-sand-50 placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-sand-300"
              />
              {switchError && (
                <p className="rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-3 py-2 text-xs text-status-cleaning">
                  {switchError}
                </p>
              )}
              <button
                type="submit"
                disabled={stationPin.length !== 4 || Boolean(switchingRole)}
                className="w-full rounded-full bg-gold-500 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
              >
                {switchingRole ? "Verifying…" : "Switch Station"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
