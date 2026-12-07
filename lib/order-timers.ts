import type { OrderRecord, OrderStatus, OrderTimerState } from "./pms-types";

/**
 * In-memory live preparation timers for kitchen orders.
 *
 * DESIGN CONTRACT (per owner requirement):
 *  - NOTHING here is ever written to pms-state.json, Supabase, or any other
 *    persistent store. No DB tables, no timing records on disk.
 *  - The timer is a temporary server-side session: it survives page refreshes
 *    on both the Kitchen Display and the customer QR tracking page, and is
 *    shared by both because they read the same server clock anchor.
 *  - If the server process restarts, timers reset — that is the intended
 *    "temporary active session" lifecycle.
 *
 * Both interfaces render MM:SS by computing  (serverNow - startedAt)  from the
 * SAME startedAt anchor, so kitchen and customer always see the same value.
 */

interface TimerEntry {
  startedAt: number;
  durationMs: number | null;
}

// globalThis keeps the map alive across Next.js dev-server hot reloads.
const globalKey = "__rukmaniOrderTimers";
const store: Map<string, TimerEntry> =
  ((globalThis as Record<string, unknown>)[globalKey] as Map<string, TimerEntry>) ??
  new Map<string, TimerEntry>();
(globalThis as Record<string, unknown>)[globalKey] = store;

/** Entries older than this are purged lazily (a service never lasts 12h). */
const TIMER_TTL_MS = 12 * 60 * 60 * 1000;

function purgeStale(now: number) {
  for (const [id, t] of store) {
    const reference = t.startedAt + (t.durationMs ?? 0);
    if (now - reference > TIMER_TTL_MS) store.delete(id);
  }
}

/** Start (or keep) the live timer for an order. Idempotent. */
export function startOrderTimer(orderId: string, now = Date.now()): void {
  purgeStale(now);
  const existing = store.get(orderId);
  if (existing && existing.durationMs === null) return; // already running
  store.set(orderId, { startedAt: now, durationMs: null });
}

/** Stop the timer and freeze the final preparation duration. Idempotent. */
export function stopOrderTimer(orderId: string, now = Date.now()): void {
  purgeStale(now);
  const existing = store.get(orderId);
  if (!existing || existing.durationMs !== null) return; // nothing to stop
  existing.durationMs = Math.max(0, now - existing.startedAt);
}

/** Drop the timer entirely (order rejected / cancelled). */
export function clearOrderTimer(orderId: string): void {
  store.delete(orderId);
}

/**
 * Reconcile the in-memory map with the current order list:
 *  - a "preparing" order without a timer gets one anchored at the first moment
 *    it is observed (covers server restarts — temporary session semantics),
 *  - an order that reached ready/served/billed with a still-running timer is
 *    stopped (covers any direct status jumps outside the KDS buttons),
 *  - rejected/cancelled orders lose their timer.
 */
export function reconcileOrderTimers(orders: OrderRecord[], now = Date.now()): void {
  purgeStale(now);
  for (const o of orders) {
    switch (o.status as OrderStatus) {
      case "preparing":
        if (!store.has(o.id)) startOrderTimer(o.id, now);
        break;
      case "ready":
      case "served":
      case "billed":
        stopOrderTimer(o.id, now);
        break;
      case "rejected":
      case "cancelled":
        clearOrderTimer(o.id);
        break;
      default:
        break;
    }
  }
}

/** Snapshot of timers for the given orders (or every known timer). */
export function snapshotOrderTimers(
  orders?: OrderRecord[],
  now = Date.now()
): Record<string, OrderTimerState> {
  purgeStale(now);
  const out: Record<string, OrderTimerState> = {};
  if (orders) {
    for (const o of orders) {
      const t = store.get(o.id);
      if (t) out[o.id] = { startedAt: t.startedAt, durationMs: t.durationMs };
    }
    return out;
  }
  for (const [id, t] of store) {
    out[id] = { startedAt: t.startedAt, durationMs: t.durationMs };
  }
  return out;
}
