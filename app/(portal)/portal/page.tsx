"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  IndianRupee,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import { ROLE_LANDINGS } from "@/components/portal/PortalShell";
import type { DerivedRoomStatus } from "@/lib/pms-types";

const STATUS_TILE_STYLES: Record<
  DerivedRoomStatus,
  { bg: string; label: string; dot: string }
> = {
  available: {
    bg: "border-status-available/40 bg-status-available/12 text-status-available",
    label: "Available",
    dot: "bg-status-available",
  },
  occupied: {
    bg: "border-status-occupied/40 bg-status-occupied/12 text-status-occupied",
    label: "Occupied",
    dot: "bg-status-occupied",
  },
  cleaning: {
    bg: "border-status-cleaning/40 bg-status-cleaning/12 text-status-cleaning",
    label: "Cleaning",
    dot: "bg-status-cleaning",
  },
  reserved: {
    bg: "border-status-reserved/40 bg-status-reserved/12 text-status-reserved",
    label: "Reserved",
    dot: "bg-status-reserved",
  },
  cleaning_in_progress: {
    bg: "border-status-progress/50 bg-status-progress/12 text-status-progress",
    label: "Cleaning…",
    dot: "bg-status-progress",
  },
  maintenance: {
    bg: "border-status-maintenance/40 bg-status-maintenance/10 text-status-maintenance",
    label: "Maintenance",
    dot: "bg-status-maintenance",
  },
};

export default function PortalDashboard() {
  const router = useRouter();
  const { snapshot, loading, error, actionBusy, refresh, runAction } = usePortalState(5000);

  useEffect(() => {
    const role = snapshot?.user.role;
    if (role && role !== "owner" && role !== "management") {
      router.replace(ROLE_LANDINGS[role]);
    }
  }, [snapshot?.user.role, router]);

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading live hotel operations…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Could not load portal snapshot."}
      </div>
    );
  }

  if (snapshot.user.role !== "owner" && snapshot.user.role !== "management") {
    return null;
  }

  const today = new Date().toISOString().split("T")[0];
  const checkedInBookingIds = new Set(
    snapshot.stays
      .filter((s) => s.status === "checked_in" && s.bookingId)
      .map((s) => s.bookingId as string)
  );

  const arrivalsToday = snapshot.bookings.filter(
    (b) => b.status === "confirmed" && b.checkIn <= today && !checkedInBookingIds.has(b.id)
  );

  const counts: Record<DerivedRoomStatus, number> = {
    available: snapshot.roomBoard.filter((r) => r.derivedStatus === "available").length,
    occupied: snapshot.roomBoard.filter((r) => r.derivedStatus === "occupied").length,
    cleaning: snapshot.roomBoard.filter((r) => r.derivedStatus === "cleaning").length,
    cleaning_in_progress: snapshot.roomBoard.filter(
      (r) => r.derivedStatus === "cleaning_in_progress"
    ).length,
    maintenance: snapshot.roomBoard.filter((r) => r.derivedStatus === "maintenance").length,
    reserved: snapshot.roomBoard.filter((r) => r.derivedStatus === "reserved").length,
  };

  const pendingQrOrders = snapshot.orders.filter((o) => o.status === "pending");
  const kitchenActiveOrders = snapshot.orders.filter((o) =>
    ["approved", "preparing", "ready"].includes(o.status)
  );

  // Expected departures: occupied rooms whose checkout date is today or overdue
  const departuresToday = snapshot.roomBoard.filter(
    (r) => r.activeStay && r.activeStay.expectedCheckoutDate <= today
  );

  // Housekeeping alerts: rooms needing cleaning, in progress, or under maintenance
  const housekeepingAlerts =
    counts.cleaning + counts.cleaning_in_progress + counts.maintenance;

  // Monthly Room (PG) occupancy — counted operationally, NEVER in revenue math
  const monthlyOccupied = snapshot.roomBoard.filter(
    (r) => r.category.slug === "monthly-pg" && r.derivedStatus === "occupied"
  ).length;
  const monthlyTotal = snapshot.roomBoard.filter(
    (r) => r.category.slug === "monthly-pg"
  ).length;

  const todayBills = snapshot.bills.filter((b) => b.createdAt.startsWith(today));
  const salesToday = todayBills.reduce((s, b) => s + b.total, 0);
  // Bills only ever contain real charges — Monthly Room rentals never enter here.
  const roomRevenueToday = todayBills
    .filter((b) => b.billType === "stay_checkout")
    .reduce((s, b) => s + b.total, 0);
  const diningRevenueToday = todayBills
    .filter((b) => b.billType === "restaurant")
    .reduce((s, b) => s + b.total, 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
            Live Property Overview · {today}
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            Operations Dashboard
          </h1>
          <p className="mt-1 text-sm text-sand-200">
            Website bookings, 18-room board, QR restaurant orders, kitchen tickets, and GST
            billing synchronised in one live system.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refresh()}
          className="inline-flex items-center gap-2 rounded-full border hairline bg-ink-900 px-4 py-2 text-xs font-semibold text-sand-100 hover:bg-ink-800"
        >
          <RefreshCw className="h-3.5 w-3.5 text-gold-400" /> Refresh Live Data
        </button>
      </div>

      {/* Operational Stat Strip — 18-room property at a glance */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card-premium p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <BedDouble className="h-3.5 w-3.5 text-gold-400" /> Total Rooms
          </div>
          <p className="stat-figure mt-2">18</p>
          <p className="mt-0.5 text-[11px] text-sand-300">3 floors · 4 + 5 + 9</p>
        </div>
        <Link href="/portal/rooms" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <CheckCircle2 className="h-3.5 w-3.5 text-status-available" /> Available
          </div>
          <p className="stat-figure mt-2 text-status-available">{counts.available}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">clean &amp; ready to sell</p>
        </Link>
        <Link href="/portal/rooms" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <BedDouble className="h-3.5 w-3.5 text-status-occupied" /> Occupied
          </div>
          <p className="stat-figure mt-2 text-status-occupied">{counts.occupied}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            incl. {monthlyOccupied} Monthly Room{monthlyOccupied === 1 ? "" : "s"} (PG)
          </p>
        </Link>
        <Link href="/portal/housekeeping" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <Sparkles className="h-3.5 w-3.5 text-status-cleaning" /> Housekeeping Alerts
          </div>
          <p className="stat-figure mt-2 text-status-cleaning">{housekeepingAlerts}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            {counts.cleaning} to clean · {counts.cleaning_in_progress} in progress · {counts.maintenance} maintenance
          </p>
        </Link>
        <Link href="/portal/check-in" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <CalendarCheck className="h-3.5 w-3.5 text-gold-400" /> Expected Arrivals
          </div>
          <p className="stat-figure mt-2">{arrivalsToday.length}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            {snapshot.bookings.filter((b) => b.status === "confirmed").length} confirmed reservations
          </p>
        </Link>
        <Link href="/portal/rooms" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <LogOut className="h-3.5 w-3.5 text-gold-400" /> Expected Departures
          </div>
          <p className="stat-figure mt-2">{departuresToday.length}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">checkouts due today</p>
        </Link>
        <Link href="/portal/reception" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <UtensilsCrossed className="h-3.5 w-3.5 text-terracotta-500" /> Pending Orders
          </div>
          <p className="stat-figure mt-2">{pendingQrOrders.length + kitchenActiveOrders.length}</p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            {pendingQrOrders.length} new QR · {kitchenActiveOrders.length} in kitchen
          </p>
        </Link>
        <Link href="/portal/billing" className="card-premium card-premium-hover block p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sand-300">
            <IndianRupee className="h-3.5 w-3.5 text-gold-400" /> Settled Sales Today
          </div>
          <p className="stat-figure mt-2">
            ₹{salesToday.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </p>
          <p className="mt-0.5 text-[11px] text-sand-300">
            rooms ₹{roomRevenueToday.toLocaleString("en-IN", { maximumFractionDigits: 0 })} · dining ₹{diningRevenueToday.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
          </p>
        </Link>
      </div>

      {/* Financial clarity note — Monthly Room separation */}
      {monthlyTotal > 0 && (
        <p className="rounded-2xl border hairline bg-ink-900 px-4 py-2.5 text-[11px] text-sand-300">
          <CalendarClock className="mr-1.5 inline h-3.5 w-3.5 text-gold-400" />
          {monthlyTotal} Monthly Room{monthlyTotal === 1 ? "" : "s"} (PG) count toward
          occupancy but never toward daily revenue, ADR, or tariff totals — rentals are
          managed separately by the owner.
        </p>
      )}

      {/* Live 18-Room Status Strip */}
      <section className="rounded-2xl border hairline bg-ink-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-sand-50">
              18-Room Live Status Matrix
            </h2>
            <p className="text-xs text-sand-200">
              Derived automatically from active stays, reservations, and housekeeping — click
              any room to check in, check out, or mark clean.
            </p>
          </div>
          <Link
            href="/portal/rooms"
            className="inline-flex items-center gap-1.5 rounded-full bg-gold-500 px-4 py-2 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
          >
            Open Full Room Board <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-xs text-sand-200">
          {(
              [
                "available",
                "occupied",
                "cleaning",
                "cleaning_in_progress",
                "maintenance",
                "reserved",
              ] as DerivedRoomStatus[]
            ).map((st) => (
              <span key={st} className="inline-flex items-center gap-2">
                <span className={`h-3 w-3 rounded-full ${STATUS_TILE_STYLES[st].dot}`} />
                {STATUS_TILE_STYLES[st].label} ({counts[st]})
              </span>
            )
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6 lg:grid-cols-9">
          {snapshot.roomBoard.map((item) => {
            const st = STATUS_TILE_STYLES[item.derivedStatus];
            return (
              <Link
                key={item.room.id}
                href={`/portal/rooms?room=${item.room.number}`}
                className={`rounded-xl border p-3 transition hover:scale-[1.02] ${st.bg}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-base font-bold">
                    {item.room.number}
                  </span>
                  <span className={`h-2 w-2 rounded-full ${st.dot}`} />
                </div>
                <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-wider opacity-85">
                  {item.category.slug === "executive-ac"
                    ? "Exec AC"
                    : item.category.slug === "monthly-pg"
                      ? "Monthly PG"
                      : "Exec Non-AC"}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-medium">
                  {item.activeStay
                    ? item.activeStay.guestName
                    : item.pgOccupantName || (item.category.slug === "monthly-pg" && item.room.pgOccupied)
                      ? (item.pgOccupantName ?? "PG Resident")
                      : item.derivedStatus === "cleaning"
                        ? "Needs Clean"
                        : item.reservedBooking
                          ? item.reservedBooking.guestName
                          : item.category.slug === "monthly-pg"
                            ? "Vacant (PG)"
                            : "Ready"}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Two-Column Operational Queues: Pending QR Orders + Arrivals */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Pending QR Orders Quick Queue */}
        <section className="rounded-2xl border hairline bg-ink-900 p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ChefHat className="h-5 w-5 text-gold-400" />
              <h2 className="font-display text-xl text-sand-50">
                Incoming QR Orders ({pendingQrOrders.length})
              </h2>
            </div>
            <Link
              href="/portal/reception"
              className="text-xs font-semibold text-gold-300 underline"
            >
              All Orders &amp; POS →
            </Link>
          </div>

          {pendingQrOrders.length === 0 ? (
            <div className="mt-5 rounded-xl border hairline bg-ink-950 p-5 text-xs text-sand-300">
              No pending QR orders waiting for approval right now. Try placing a test order on{" "}
              <Link href="/order/T3" target="_blank" className="font-semibold text-gold-300 underline">
                /order/T3
              </Link>
              !
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {pendingQrOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-gold-500/40 bg-ink-950 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-base font-semibold text-sand-50">
                        {ord.tableLabel}
                      </span>
                      <span className="ml-2 text-xs text-sand-300">
                        · {ord.orderNumber} · ₹{ord.subtotal}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runAction({
                            action: "update_order_status",
                            orderId: ord.id,
                            status: "approved",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-status-available px-3 py-1.5 text-xs font-semibold text-[#faf7f2] hover:opacity-90 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve → Kitchen
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runAction({
                            action: "update_order_status",
                            orderId: ord.id,
                            status: "rejected",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-status-cleaning/40 px-2.5 py-1.5 text-xs font-semibold text-status-cleaning hover:bg-status-cleaning/10 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-sand-200">
                    {ord.items.map((i) => `${i.qty}× ${i.itemName}`).join(", ")}
                  </p>
                  {ord.customerNote && (
                    <p className="mt-1 text-[11px] italic text-gold-300">
                      Note: “{ord.customerNote}”
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pending Check-Ins Today */}
        <section className="rounded-2xl border hairline bg-ink-900 p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-gold-400" />
              <h2 className="font-display text-xl text-sand-50">
                Expected Arrivals ({arrivalsToday.length})
              </h2>
            </div>
            <Link
              href="/portal/check-in"
              className="text-xs font-semibold text-gold-300 underline"
            >
              Open Check-In Desk →
            </Link>
          </div>

          {arrivalsToday.length === 0 ? (
            <div className="mt-5 rounded-xl border hairline bg-ink-950 p-5 text-xs text-sand-300">
              All scheduled reservations for today have been checked in.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {arrivalsToday.map((b) => (
                <div key={b.id} className="rounded-xl border hairline bg-ink-950 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-display text-base font-semibold text-sand-50">
                        {b.guestName}
                      </p>
                      <p className="text-xs text-sand-300">
                        {b.reference} ·{" "}
                        {b.categorySlug === "executive-ac"
                          ? "Executive AC"
                          : b.categorySlug === "monthly-pg"
                            ? "Monthly Room (PG)"
                            : "Executive Non-AC"}{" "}
                        · {b.checkIn} → {b.checkOut}
                      </p>
                    </div>
                    <Link
                      href={`/portal/check-in?bookingId=${b.id}`}
                      className="rounded-full bg-gold-500 px-3.5 py-1.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
                    >
                      Assign Room &amp; Check In
                    </Link>
                  </div>
                  {b.specialRequests && (
                    <p className="mt-1.5 text-xs text-sand-200">“{b.specialRequests}”</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Owner-Only Security & Audit Trail Preview */}
      {snapshot.user.role === "owner" && snapshot.auditLogs.length > 0 && (
        <section className="rounded-2xl border hairline bg-ink-900 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-gold-400" />
              <h2 className="font-display text-xl text-sand-50">
                Recent Audit Trail (Owner Only)
              </h2>
            </div>
            <Link
              href="/portal/settings"
              className="text-xs font-semibold text-gold-300 underline"
            >
              Full Audit Log →
            </Link>
          </div>

          <ul className="mt-4 divide-y divide-[#d5c8b4]/50 text-xs">
            {snapshot.auditLogs.slice(0, 5).map((log) => (
              <li key={log.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span className="text-sand-100">
                  <strong className="font-semibold text-gold-300">[{log.action}]</strong>{" "}
                  {log.summary}
                </span>
                <span className="text-sand-300">
                  {log.actorName} ·{" "}
                  {new Date(log.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
