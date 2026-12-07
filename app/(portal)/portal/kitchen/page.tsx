"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ChefHat, Clock, Flame, RefreshCw, Timer } from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import { formatPrepMs, usePrepElapsedMs } from "@/components/shared/prep-timer";
import type { OrderRecord, OrderStatus, OrderTimerState } from "@/lib/pms-types";

function elapsedMinutes(iso: string): number {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

/**
 * Live preparation timer strip on a KDS ticket. Ticks every second while the
 * kitchen is cooking; freezes at the final preparation time once the order is
 * marked completed. Driven by the shared in-memory server timer — never by
 * any persisted field — so the customer QR page shows the identical value.
 */
function PrepTimerStrip({
  timer,
  serverOffsetMs,
  status,
}: {
  timer: OrderTimerState | undefined;
  serverOffsetMs: number;
  status: OrderStatus;
}) {
  const elapsedMs = usePrepElapsedMs(timer, serverOffsetMs);
  if (!timer || elapsedMs === null) return null;
  const final = timer.durationMs !== null;
  if (!final && status !== "preparing") return null;

  return (
    <div
      className={`mt-2.5 flex items-center justify-between rounded-xl border px-3 py-2 ${
        final
          ? "border-status-available/40 bg-status-available/10"
          : "border-terracotta-500/45 bg-terracotta-500/10"
      }`}
    >
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
          final ? "text-status-available" : "text-terracotta-500"
        }`}
      >
        <Timer className="h-3.5 w-3.5" />
        {final ? "Prepared in" : "Preparing for"}
      </span>
      <span
        className={`inline-flex items-center gap-2 font-mono text-sm font-bold tabular-nums ${
          final ? "text-status-available" : "text-terracotta-500"
        }`}
      >
        {!final && (
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-terracotta-500" />
        )}
        {formatPrepMs(elapsedMs)}
      </span>
    </div>
  );
}

export default function PortalKitchenDisplayPage() {
  const { snapshot, loading, error, actionBusy, refresh, runAction } = usePortalState(3500);

  // Freeze the server-clock offset each time a snapshot lands so every ticket
  // on the board ticks from the same anchor as the customer QR pages.
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const serverTime = snapshot?.serverTime;
  useEffect(() => {
    if (typeof serverTime !== "number") return;
    const t = setTimeout(() => setServerOffsetMs(serverTime - Date.now()), 0);
    return () => clearTimeout(t);
  }, [serverTime]);

  if (loading && !snapshot) {
    return (
      <div className="card-premium p-8 text-sm text-sand-200">
        Loading Kitchen Display System (KDS)…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load kitchen tickets."}
      </div>
    );
  }

  const approvedTickets = snapshot.orders.filter((o) => o.status === "approved");
  const preparingTickets = snapshot.orders.filter((o) => o.status === "preparing");
  const readyTickets = snapshot.orders.filter((o) => o.status === "ready");
  const canServe = snapshot.user.role !== "kitchen";

  const allActive = [...approvedTickets, ...preparingTickets, ...readyTickets];
  const longestWait = allActive.length
    ? Math.max(...allActive.map((o) => elapsedMinutes(o.approvedAt || o.createdAt)))
    : 0;
  const totalDishes = allActive.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + i.qty, 0),
    0
  );

  const columns: {
    key: OrderStatus;
    title: string;
    icon: typeof ChefHat;
    iconClass: string;
    badgeClass: string;
    tickets: OrderRecord[];
    emptyHint: string;
  }[] = [
    {
      key: "approved",
      title: "New Tickets",
      icon: ChefHat,
      iconClass: "text-gold-400",
      badgeClass: "bg-gold-500 text-[#faf7f2]",
      tickets: approvedTickets,
      emptyHint: "Queue is clear — approved tickets land here.",
    },
    {
      key: "preparing",
      title: "Cooking Now",
      icon: Flame,
      iconClass: "text-terracotta-500",
      badgeClass: "bg-terracotta-500 text-[#faf7f2]",
      tickets: preparingTickets,
      emptyHint: "Nothing on the range right now.",
    },
    {
      key: "ready",
      title: "Ready for Pickup",
      icon: CheckCircle2,
      iconClass: "text-status-available",
      badgeClass: "bg-status-available text-[#faf7f2]",
      tickets: readyTickets,
      emptyHint: "No plated orders waiting at the pass.",
    },
  ];

  function renderTicketCard(ord: OrderRecord) {
    const mins = elapsedMinutes(ord.approvedAt || ord.createdAt);
    const urgent = mins >= 15 && ord.status !== "ready";

    return (
      <div
        key={ord.id}
        className={`rounded-2xl border p-4 shadow-xs transition ${
          urgent
            ? "border-status-cleaning/60 bg-status-cleaning/10"
            : "hairline bg-ink-950"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-[#faf7f2] ${
                ord.tableType === "room" ? "bg-status-occupied" : "bg-gold-500"
              }`}
            >
              {ord.tableLabel}
            </span>
            <span className="font-mono text-xs font-semibold text-sand-200">
              {ord.orderNumber}
            </span>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              urgent
                ? "bg-status-cleaning text-[#faf7f2]"
                : "bg-ink-800 text-sand-200"
            }`}
          >
            <Clock className="h-3 w-3" /> {mins}m
          </span>
        </div>

        <ul className="mt-3 divide-y divide-[#d5c8b4]/45 border-y hairline py-2 text-sm">
          {ord.items.map((it) => (
            <li key={it.id} className="flex items-start justify-between gap-2 py-1.5">
              <span className="font-semibold text-sand-50">
                <strong className="mr-1.5 inline-block rounded bg-ink-800 px-1.5 py-0.5 text-xs">
                  {it.qty}×
                </strong>
                {it.itemName}
              </span>
            </li>
          ))}
        </ul>

        {ord.customerNote && (
          <p className="mt-2.5 rounded-xl border border-terracotta-500/40 bg-terracotta-500/10 px-3 py-2 text-xs font-semibold text-terracotta-500">
            Chef Note: “{ord.customerNote}”
          </p>
        )}

        {(ord.status === "preparing" || ord.status === "ready") && (
          <PrepTimerStrip
            timer={snapshot?.orderTimers?.[ord.id]}
            serverOffsetMs={serverOffsetMs}
            status={ord.status}
          />
        )}

        <div className="mt-3">
          {ord.status === "approved" && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() =>
                runAction({
                  action: "update_order_status",
                  orderId: ord.id,
                  status: "preparing",
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-terracotta-500 px-4 py-3 text-sm font-bold text-[#faf7f2] hover:bg-terracotta-600 disabled:opacity-50"
            >
              <Flame className="h-4 w-4" /> Start Cooking
            </button>
          )}

          {ord.status === "preparing" && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() =>
                runAction({
                  action: "update_order_status",
                  orderId: ord.id,
                  status: "ready",
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-status-available px-4 py-3 text-sm font-bold text-[#faf7f2] hover:opacity-95 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" /> Mark Ready for Pickup
            </button>
          )}

          {ord.status === "ready" && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-status-available">
                ✓ Plated &amp; Awaiting Runner
              </span>
              {canServe && (
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runAction({
                      action: "update_order_status",
                      orderId: ord.id,
                      status: "served",
                    })
                  }
                  className="rounded-lg bg-status-occupied px-3 py-1.5 text-xs font-semibold text-[#faf7f2]"
                >
                  Mark Served
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-7rem)] flex-col space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">
            Rukmani Restro Kitchen · Zero Financial Data Exposed
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            Kitchen Display System (KDS)
          </h1>
          <p className="mt-1 text-sm text-sand-200">
            Auto-syncing every 3.5 seconds. Only reception-approved tickets appear here.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center gap-2 rounded-full border hairline bg-ink-900 px-4 py-2 text-xs font-semibold text-sand-100 hover:bg-ink-800"
        >
          <RefreshCw className="h-3.5 w-3.5 text-gold-400" /> Sync Tickets
        </button>
      </div>

      {/* Live kitchen summary bar — keeps the board informative even when quiet */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card-premium p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            Active Tickets
          </p>
          <p className="stat-figure mt-1.5">{allActive.length}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            {approvedTickets.length} new · {preparingTickets.length} cooking ·{" "}
            {readyTickets.length} ready
          </p>
        </div>
        <div className="card-premium p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            Dishes In Pipeline
          </p>
          <p className="stat-figure mt-1.5">{totalDishes}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">total items across tickets</p>
        </div>
        <div className="card-premium p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            Longest Wait
          </p>
          <p
            className={`stat-figure mt-1.5 ${
              longestWait >= 15 ? "text-status-cleaning" : ""
            }`}
          >
            {longestWait}m
          </p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            {longestWait >= 15 ? "over the 15-minute mark" : "all tickets within target"}
          </p>
        </div>
        <div className="card-premium p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            Service Status
          </p>
          <p className="stat-figure mt-1.5 inline-flex items-center gap-2 text-status-available">
            <Timer className="h-5 w-5" /> Live
          </p>
          <p className="mt-0.5 text-[11px] text-sand-300">synced with reception &amp; QR</p>
        </div>
      </div>

      {/* Ticket columns — stretch to fill the board */}
      <div className="grid flex-1 items-stretch gap-5 lg:grid-cols-3">
        {columns.map((col) => (
          <section
            key={col.key}
            className="card-premium flex min-h-[24rem] flex-col p-4"
          >
            <div className="flex items-center justify-between border-b hairline pb-3">
              <div className="flex items-center gap-2">
                <col.icon className={`h-4 w-4 ${col.iconClass}`} />
                <h2 className="font-display text-lg text-sand-50">{col.title}</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${col.badgeClass}`}
              >
                {col.tickets.length}
              </span>
            </div>
            <div className="mt-4 flex-1 space-y-3">
              {col.tickets.length === 0 ? (
                <div className="flex h-full min-h-40 flex-col items-center justify-center rounded-xl border border-dashed hairline text-center">
                  <col.icon className={`h-6 w-6 ${col.iconClass} opacity-40`} />
                  <p className="mt-2 px-4 text-xs text-sand-300">{col.emptyHint}</p>
                </div>
              ) : (
                col.tickets.map(renderTicketCard)
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
