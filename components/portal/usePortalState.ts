"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SessionUser } from "@/lib/portal-auth";
import { getPortalToken, portalFetch } from "./client-session";
import type {
  AuditLogRecord,
  BillRecord,
  BookingRecord,
  DerivedRoomBoardItem,
  FeedbackRecord,
  MenuItemRecord,
  OrderRecord,
  OrderTimerMap,
  RoomCategoryRecord,
  StayRecord,
  TableRecord,
  TallyExportRecord,
} from "@/lib/pms-types";

export interface PortalSnapshot {
  user: SessionUser;
  roomBoard: DerivedRoomBoardItem[];
  categories: RoomCategoryRecord[];
  bookings: BookingRecord[];
  stays: StayRecord[];
  menuItems: MenuItemRecord[];
  tables: TableRecord[];
  orders: OrderRecord[];
  bills: BillRecord[];
  feedback: FeedbackRecord[];
  tallyExports: TallyExportRecord[];
  auditLogs: AuditLogRecord[];
  /** Temporary in-memory prep timers (never persisted) + server clock anchor. */
  orderTimers: OrderTimerMap;
  serverTime: number;
}

export function usePortalState(pollIntervalMs = 5000) {
  const [snapshot, setSnapshot] = useState<PortalSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await portalFetch("/api/portal/state", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Unable to load portal state.");
        setLoading(false);
        return;
      }
      const data = (await res.json()) as PortalSnapshot;
      setSnapshot(data);
      setError(null);
      setLoading(false);
    } catch {
      setError("Network error connecting to hotel server.");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void refresh();
    }, 0);
    const interval = setInterval(() => {
      void refresh();
    }, pollIntervalMs);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [refresh, pollIntervalMs]);

  // ── Live multi-staff sync ──────────────────────────────────────────────
  // Subscribe to the staff SSE channel: any change to the shared PMS state
  // (including actions by OTHER signed-in staff, detected via the Supabase
  // document version) triggers an immediate refetch. The polling loop above
  // remains as a fallback. EventSource auto-reconnects; on every reconnect
  // the server pushes the current fingerprint, and we refresh on `open` so
  // nothing is missed after a network drop. Cleaned up on unmount.
  const eventsRef = useRef<EventSource | null>(null);
  useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    try {
      const token = getPortalToken();
      const url = token
        ? `/api/portal/events?session=${encodeURIComponent(token)}`
        : "/api/portal/events";
      es = new EventSource(url);
      eventsRef.current = es;
      es.onmessage = () => {
        void refresh();
      };
      es.onopen = () => {
        // Fresh fingerprint arrives on (re)connect — sync up after drops.
        void refresh();
      };
      es.onerror = () => {
        // EventSource retries automatically; polling covers the gap.
      };
    } catch {
      // SSE unsupported — polling fallback already active
    }
    return () => {
      es?.close();
      eventsRef.current = null;
    };
  }, [refresh]);

  const runAction = useCallback(
    async <T = Record<string, unknown>>(
      payload: Record<string, unknown>
    ): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
      setActionBusy(true);
      try {
        const res = await portalFetch("/api/portal/actions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json();
        if (!res.ok) {
          setActionBusy(false);
          return { ok: false, error: body.error || "Operation failed." };
        }
        await refresh();
        setActionBusy(false);
        return { ok: true, data: body as T };
      } catch {
        setActionBusy(false);
        return { ok: false, error: "Network error executing action." };
      }
    },
    [refresh]
  );

  return { snapshot, loading, error, actionBusy, refresh, runAction };
}
