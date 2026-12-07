"use client";

import { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  ChefHat,
  ChevronDown,
  ConciergeBell,
  Crown,
  Sparkles,
} from "lucide-react";
import type { StaffRole } from "@/lib/pms-types";

/**
 * Animated Station Switcher — a compact floating navigation element.
 *
 * Collapsed: a single premium pill showing ONLY the active station.
 * Click: a glass panel unfolds from the button with a subtle 3D rotation,
 * listing all five stations (minimal icon + label), the active one
 * highlighted with a pulsing indicator. Hover lifts each row gently.
 * Selecting a station collapses the panel and hands off to the portal's
 * existing authenticated role-switch flow (RBAC is unchanged and still
 * enforced server-side — this component never bypasses it).
 * Closes on selection, outside click, or Escape.
 */

interface StationDef {
  role: StaffRole;
  label: string;
  tagline: string;
  icon: typeof Crown;
}

const STATIONS: StationDef[] = [
  { role: "owner", label: "Owner", tagline: "Full control & financials", icon: Crown },
  { role: "management", label: "Management", tagline: "Operations oversight", icon: Briefcase },
  { role: "reception", label: "Reception", tagline: "Front desk & bookings", icon: ConciergeBell },
  { role: "kitchen", label: "Kitchen", tagline: "Live KDS & prep tickets", icon: ChefHat },
  { role: "housekeeping", label: "Housekeeping", tagline: "Rooms & upkeep", icon: Sparkles },
];

const COLLAPSE_MS = 170;

export default function StationSwitcher({
  current,
  busy,
  onSwitch,
}: {
  current: StaffRole;
  busy: boolean;
  onSwitch: (role: StaffRole) => void;
}) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = STATIONS.find((s) => s.role === current) ?? STATIONS[0];

  function requestClose() {
    if (!open || closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, COLLAPSE_MS);
  }

  function toggle() {
    if (open) requestClose();
    else setOpen(true);
  }

  function choose(role: StaffRole) {
    requestClose();
    if (role === current || busy) return;
    // Let the collapse animation begin, then hand off to the dashboard swap.
    setTimeout(() => onSwitch(role), 120);
  }

  // Close on outside click / Escape while expanded.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        requestClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closing]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  return (
    <div ref={wrapRef} className="relative">
      {/* Collapsed: compact floating pill showing ONLY the active station */}
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`group inline-flex items-center gap-2 rounded-full border bg-ink-900/90 py-1.5 pl-2 pr-3 shadow-[var(--shadow-card)] backdrop-blur-md transition-all duration-200 hover:-translate-y-px hover:shadow-[var(--shadow-lifted)] disabled:opacity-60 ${
          open ? "border-gold-500/60" : "hairline hover:border-gold-500/45"
        }`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-500 text-[#faf7f2] shadow-xs transition-transform duration-200 group-hover:scale-105">
          <active.icon className="h-3.5 w-3.5" aria-hidden />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-gold-400">
            Station
          </span>
          <span className="block text-xs font-semibold text-sand-50">
            {busy ? "Switching…" : active.label}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-sand-300 transition-transform duration-300 ${
            open ? "rotate-180 text-gold-400" : ""
          }`}
          aria-hidden
        />
      </button>

      {/* Expanded: floating glass panel unfolding from the button (3D) */}
      {open && (
        <div
          role="menu"
          aria-label="Switch station"
          className={`absolute left-0 right-auto top-[calc(100%+0.55rem)] z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border hairline bg-ink-900/95 p-2 shadow-[var(--shadow-lifted)] backdrop-blur-xl sm:left-auto sm:right-0 ${
            closing ? "station-panel-out" : "station-panel-in"
          }`}
        >
          <p className="px-3 pb-1.5 pt-2 text-[10px] font-bold uppercase tracking-[0.22em] text-gold-400">
            Switch Station
          </p>
          <div className="space-y-1">
            {STATIONS.map((station, i) => {
              const isActive = station.role === current;
              return (
                <button
                  key={station.role}
                  type="button"
                  role="menuitem"
                  aria-current={isActive ? "true" : undefined}
                  onClick={() => choose(station.role)}
                  style={{ animationDelay: `${60 + i * 40}ms` }}
                  className={`station-item-in group/item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-200 ${
                    isActive
                      ? "bg-gold-500 text-[#faf7f2] shadow-sm"
                      : "text-sand-100 hover:-translate-y-px hover:scale-[1.02] hover:bg-ink-800"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      isActive
                        ? "bg-[#faf7f2]/15 text-[#faf7f2]"
                        : "bg-ink-950 text-gold-400 group-hover/item:text-gold-300"
                    }`}
                  >
                    <station.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-sm font-semibold ${
                        isActive ? "text-[#faf7f2]" : "text-sand-50"
                      }`}
                    >
                      {station.label}
                    </span>
                    <span
                      className={`block truncate text-[11px] ${
                        isActive ? "text-[#faf7f2]/80" : "text-sand-300"
                      }`}
                    >
                      {station.tagline}
                    </span>
                  </span>
                  {isActive ? (
                    <span
                      className="station-dot-active h-2 w-2 shrink-0 rounded-full bg-[#faf7f2]"
                      aria-label="Active station"
                    />
                  ) : (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-ink-700 transition-colors group-hover/item:bg-gold-500/50" />
                  )}
                </button>
              );
            })}
          </div>
          <p className="border-t hairline px-3 pb-1.5 pt-2 text-[10px] text-sand-300">
            One station stays active — permissions follow the selected role.
          </p>
        </div>
      )}
    </div>
  );
}
