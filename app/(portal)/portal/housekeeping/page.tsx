"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Timer,
  Wrench,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import type { DerivedRoomBoardItem } from "@/lib/pms-types";

export default function HousekeepingPage() {
  const { snapshot, loading, error, actionBusy, runAction } = usePortalState(5000);
  const [toast, setToast] = useState<string | null>(null);
  const [issueDrafts, setIssueDrafts] = useState<Record<string, string>>({});

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading housekeeping queue…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Could not load housekeeping state."}
      </div>
    );
  }

  const role = snapshot.user.role;
  const canResolve = role === "owner" || role === "management";

  const cleaningRequired = snapshot.roomBoard.filter((r) => r.derivedStatus === "cleaning");
  const inProgress = snapshot.roomBoard.filter(
    (r) => r.derivedStatus === "cleaning_in_progress"
  );
  const maintenance = snapshot.roomBoard.filter((r) => r.derivedStatus === "maintenance");
  const readyCount = snapshot.roomBoard.filter(
    (r) => r.derivedStatus === "available" || r.derivedStatus === "reserved"
  ).length;

  async function startCleaning(roomNumber: string) {
    const res = await runAction({
      action: "set_housekeeping",
      roomNumber,
      housekeeping: "cleaning",
    });
    setToast(
      res.ok
        ? `Room ${roomNumber} — cleaning started.`
        : res.error
    );
  }

  async function markCleaned(roomNumber: string) {
    const res = await runAction({
      action: "set_housekeeping",
      roomNumber,
      housekeeping: "clean",
    });
    setToast(
      res.ok
        ? `Room ${roomNumber} marked CLEAN — back on the sellable board (GREEN).`
        : res.error
    );
  }

  async function reportMaintenance(roomNumber: string) {
    const issue = (issueDrafts[roomNumber] || "").trim();
    if (!issue) {
      setToast(`Describe the issue for Room ${roomNumber} before reporting.`);
      return;
    }
    const res = await runAction({ action: "report_maintenance", roomNumber, issue });
    if (res.ok) {
      setToast(`Maintenance reported for Room ${roomNumber} — room blocked from sale.`);
      setIssueDrafts((d) => ({ ...d, [roomNumber]: "" }));
    } else {
      setToast(res.error);
    }
  }

  async function resolveMaintenance(roomNumber: string) {
    const res = await runAction({ action: "resolve_maintenance", roomNumber });
    setToast(
      res.ok
        ? `Room ${roomNumber} maintenance resolved — room sent to cleaning queue.`
        : res.error
    );
  }

  function RoomTaskCard({
    item,
    tone,
    actionLabel,
    onAction,
  }: {
    item: DerivedRoomBoardItem;
    tone: "red" | "orange";
    actionLabel: string;
    onAction: () => void;
  }) {
    return (
      <article
        className={`flex flex-col justify-between rounded-2xl border p-4 ${
          tone === "red"
            ? "border-status-cleaning/50 bg-status-cleaning/10"
            : "border-status-progress/50 bg-status-progress/10"
        }`}
      >
        <div>
          <div className="flex items-center justify-between">
            <p className="font-display text-2xl text-sand-50">Room {item.room.number}</p>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sand-200/70">
              Floor {item.room.floor}
            </span>
          </div>
          <p className="mt-1 text-xs text-sand-200/80">
            {item.room.housekeeping === "dirty"
              ? "Awaiting cleaning after checkout."
              : "Cleaning in progress — inspect before release."}
          </p>
        </div>
        <button
          type="button"
          disabled={actionBusy}
          onClick={onAction}
          className={`mt-4 rounded-full px-4 py-2 text-xs font-semibold transition ${
            tone === "red"
              ? "bg-status-cleaning text-[#faf7f2] hover:opacity-90"
              : "bg-status-progress text-[#faf7f2] hover:opacity-90"
          } disabled:opacity-50`}
        >
          {actionLabel}
        </button>
      </article>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
            Housekeeping Operations
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">Room Cleaning Queue</h1>
          <p className="mt-1 max-w-2xl text-sm text-sand-200">
            Checkout automatically flags a room for cleaning. Start the task, complete it,
            and the room returns to the sellable board — never the other way around.
          </p>
        </div>
        {toast && (
          <p className="rounded-xl border hairline bg-ink-900 px-4 py-2 text-xs text-sand-100">
            {toast}
          </p>
        )}
      </div>

      {/* Summary chips */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "Cleaning Required",
            count: cleaningRequired.length,
            icon: Sparkles,
            cls: "border-status-cleaning/50 bg-status-cleaning/10 text-status-cleaning",
          },
          {
            label: "In Progress",
            count: inProgress.length,
            icon: Timer,
            cls: "border-status-progress/50 bg-status-progress/10 text-status-progress",
          },
          {
            label: "Maintenance Holds",
            count: maintenance.length,
            icon: Wrench,
            cls: "border-status-maintenance/40 bg-status-maintenance/10 text-status-maintenance",
          },
          {
            label: "Ready / Sellable",
            count: readyCount,
            icon: CheckCircle2,
            cls: "border-status-available/45 bg-status-available/10 text-status-available",
          },
        ].map((chip) => (
          <div
            key={chip.label}
            className={`rounded-2xl border p-4 ${chip.cls}`}
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
              <chip.icon className="h-3.5 w-3.5" aria-hidden />
              {chip.label}
            </div>
            <p className="mt-2 font-display text-3xl text-sand-50">{chip.count}</p>
          </div>
        ))}
      </div>

      {/* Cleaning required queue */}
      <section>
        <h2 className="font-display text-xl text-sand-50">
          Cleaning Required ({cleaningRequired.length})
        </h2>
        {cleaningRequired.length === 0 ? (
          <p className="mt-3 rounded-2xl border hairline bg-ink-900 p-5 text-sm text-sand-200">
            No rooms waiting for cleaning. New checkout checkouts appear here automatically.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {cleaningRequired.map((item) => (
              <RoomTaskCard
                key={item.room.number}
                item={item}
                tone="red"
                actionLabel="Start Cleaning"
                onAction={() => startCleaning(item.room.number)}
              />
            ))}
          </div>
        )}
      </section>

      {/* In progress queue */}
      <section>
        <h2 className="font-display text-xl text-sand-50">
          Cleaning In Progress ({inProgress.length})
        </h2>
        {inProgress.length === 0 ? (
          <p className="mt-3 rounded-2xl border hairline bg-ink-900 p-5 text-sm text-sand-200">
            No active cleaning tasks right now.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {inProgress.map((item) => (
              <RoomTaskCard
                key={item.room.number}
                item={item}
                tone="orange"
                actionLabel="Mark Cleaned · Ready"
                onAction={() => markCleaned(item.room.number)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Maintenance holds */}
      <section>
        <h2 className="font-display text-xl text-sand-50">
          Maintenance Holds ({maintenance.length})
        </h2>
        {maintenance.length === 0 ? (
          <p className="mt-3 rounded-2xl border hairline bg-ink-900 p-5 text-sm text-sand-200">
            No open maintenance issues.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {maintenance.map((item) => (
              <article
                key={item.room.number}
                className="rounded-2xl border border-status-maintenance/40 bg-status-maintenance/10 p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="font-display text-2xl text-sand-50">
                    Room {item.room.number}
                  </p>
                  <AlertTriangle className="h-4 w-4 text-status-cleaning" aria-hidden />
                </div>
                <p className="mt-2 text-sm text-sand-100">{item.room.maintenanceIssue}</p>
                <p className="mt-1 text-[11px] text-sand-200/60">
                  Reported by {item.room.maintenanceReportedBy} ·{" "}
                  {item.room.maintenanceReportedAt
                    ? new Date(item.room.maintenanceReportedAt).toLocaleString("en-IN")
                    : ""}
                </p>
                {canResolve && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => resolveMaintenance(item.room.number)}
                    className="mt-4 rounded-full bg-sand-50 px-4 py-2 text-xs font-semibold text-[#1b1612] hover:opacity-90 disabled:opacity-50"
                  >
                    Resolve → Send to Cleaning
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Report maintenance */}
      <section>
        <h2 className="font-display text-xl text-sand-50">Report a Maintenance Issue</h2>
        <p className="mt-1 text-xs text-sand-200/70">
          Reporting blocks the room from check-in until management resolves the issue and
          the room is cleaned.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snapshot.roomBoard
            .filter((item) => item.derivedStatus !== "maintenance")
            .map((item) => (
              <div
                key={item.room.number}
                className="rounded-2xl border hairline bg-ink-900 p-4"
              >
                <p className="font-display text-lg text-sand-50">Room {item.room.number}</p>
                <div className="mt-2 flex gap-2">
                  <input
                    value={issueDrafts[item.room.number] || ""}
                    onChange={(e) =>
                      setIssueDrafts((d) => ({
                        ...d,
                        [item.room.number]: e.target.value,
                      }))
                    }
                    placeholder="e.g. AC not cooling"
                    className="min-w-0 flex-1 rounded-xl border border-ink-700 bg-ink-950 px-3 py-2 text-xs text-sand-100 focus:border-gold-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => reportMaintenance(item.room.number)}
                    className="shrink-0 rounded-xl bg-status-cleaning px-3 py-2 text-xs font-semibold text-[#faf7f2] hover:opacity-90 disabled:opacity-50"
                  >
                    Report
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
