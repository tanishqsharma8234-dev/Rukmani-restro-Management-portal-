import { useEffect, useState } from "react";
import type { OrderTimerState } from "@/lib/pms-types";

/**
 * Shared live preparation-timer utilities for the Kitchen Display and the
 * customer QR tracking page. Both compute elapsed time from the SAME
 * server-side in-memory anchor (OrderTimerState.startedAt), corrected by the
 * server clock offset, so both screens always show the same MM:SS value.
 *
 * The timer state itself is a temporary in-memory server session — it is
 * never stored in the state file or any database.
 */

/** Format milliseconds as MM:SS (minutes may exceed 59 for long preps). */
export function formatPrepMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Ticks once per second while the timer is running and returns the current
 * elapsed ms — or the frozen final duration once the order is completed.
 * Returns null when the order has no timer (not started / cleared).
 * All clock reads happen inside effects so render stays pure.
 */
export function usePrepElapsedMs(
  timer: OrderTimerState | undefined,
  serverOffsetMs: number
): number | null {
  const [elapsed, setElapsed] = useState<number | null>(null);
  const startedAt = timer?.startedAt ?? null;
  const durationMs = timer?.durationMs ?? null;

  useEffect(() => {
    if (startedAt === null || durationMs !== null) return;
    const update = () =>
      setElapsed(Math.max(0, Date.now() + serverOffsetMs - startedAt));
    const first = setTimeout(update, 0); // async first paint, render stays pure
    const id = setInterval(update, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [startedAt, durationMs, serverOffsetMs]);

  // Pure cases — no clock read needed during render:
  if (startedAt === null) return null; // no timer for this order
  if (durationMs !== null) return durationMs; // frozen final preparation time
  return elapsed; // live ticking value (owned by the effect above)
}

/** Convenience: frozen final duration if the timer completed, else null. */
export function finalPrepMs(timer: OrderTimerState | undefined): number | null {
  if (!timer || timer.durationMs === null) return null;
  return timer.durationMs;
}
