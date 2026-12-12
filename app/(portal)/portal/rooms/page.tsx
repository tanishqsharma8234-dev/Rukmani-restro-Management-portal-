"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  LogOut,
  Phone,
  Sparkles,
  UserPlus,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import type {
  BillPaymentMode,
  BillRecord,
  DerivedRoomBoardItem,
  DerivedRoomStatus,
} from "@/lib/pms-types";

const STATUS_BADGE: Record<
  DerivedRoomStatus,
  {
    title: string;
    short: string;
    cardClass: string;
    pillClass: string;
    dotClass: string;
  }
> = {
  available: {
    title: "Available · Clean",
    short: "Available",
    cardClass:
      "border-status-available/45 bg-status-available/10 hover:border-status-available",
    pillClass: "bg-status-available text-[#faf7f2]",
    dotClass: "bg-status-available",
  },
  occupied: {
    title: "Occupied",
    short: "Occupied",
    cardClass:
      "border-status-occupied/45 bg-status-occupied/10 hover:border-status-occupied",
    pillClass: "bg-status-occupied text-[#faf7f2]",
    dotClass: "bg-status-occupied",
  },
  cleaning: {
    title: "Cleaning Required",
    short: "Cleaning",
    cardClass:
      "border-status-cleaning/50 bg-status-cleaning/12 hover:border-status-cleaning",
    pillClass: "bg-status-cleaning text-[#faf7f2]",
    dotClass: "bg-status-cleaning",
  },
  cleaning_in_progress: {
    title: "Cleaning In Progress",
    short: "Cleaning…",
    cardClass:
      "border-status-progress/55 bg-status-progress/12 hover:border-status-progress",
    pillClass: "bg-status-progress text-[#faf7f2]",
    dotClass: "bg-status-progress",
  },
  maintenance: {
    title: "Maintenance Hold",
    short: "Maintenance",
    cardClass:
      "border-status-maintenance/45 bg-status-maintenance/10 hover:border-status-maintenance/70",
    pillClass: "bg-status-maintenance text-[#faf7f2]",
    dotClass: "bg-status-maintenance",
  },
  reserved: {
    title: "Reserved · Upcoming Arrival",
    short: "Reserved",
    cardClass:
      "border-status-reserved/50 bg-status-reserved/12 hover:border-status-reserved",
    pillClass: "bg-status-reserved text-[#faf7f2]",
    dotClass: "bg-status-reserved",
  },
};

const FLOOR_LABELS: Record<number, string> = {
  1: "First Floor",
  2: "Second Floor",
  3: "Third Floor",
};

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

function RoomBoardInner() {
  const searchParams = useSearchParams();
  const initialRoomParam = searchParams.get("room");

  const { snapshot, loading, error, actionBusy, runAction } = usePortalState(5000);
  const [statusFilter, setStatusFilter] = useState<"all" | DerivedRoomStatus>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [selectedRoomNum, setSelectedRoomNum] = useState<string | null>(initialRoomParam);
  const [toast, setToast] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  // Quick Walk-in / Reservation Check-In form state
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guests, setGuests] = useState(2);
  const [expectedCheckoutDate, setExpectedCheckoutDate] = useState(tomorrowIso());
  const [idProofNote, setIdProofNote] = useState("");
  const [advancePaid, setAdvancePaid] = useState(0);

  // Checkout payment state
  const [checkoutPaymentMode, setCheckoutPaymentMode] =
    useState<Exclude<BillPaymentMode, "room_charge">>("upi");
  const [generatedBill, setGeneratedBill] = useState<BillRecord | null>(null);
  const [checkedOutMonthly, setCheckedOutMonthly] = useState(false);

  const selectedItem: DerivedRoomBoardItem | undefined = useMemo(
    () => snapshot?.roomBoard.find((r) => r.room.number === selectedRoomNum),
    [snapshot?.roomBoard, selectedRoomNum]
  );

  // Escape closes the inspector modal.
  useEffect(() => {
    if (!selectedRoomNum) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedRoomNum(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedRoomNum]);

  function openRoomDrawer(item: DerivedRoomBoardItem) {
    setSelectedRoomNum(item.room.number);
    setActionErr(null);
    setGeneratedBill(null);
    setCheckedOutMonthly(false);
    if (item.reservedBooking) {
      setGuestName(item.reservedBooking.guestName);
      setGuestPhone(item.reservedBooking.guestPhone);
      setGuests(item.reservedBooking.guests);
      setExpectedCheckoutDate(item.reservedBooking.checkOut);
      setAdvancePaid(item.reservedBooking.advancePaid || 0);
      setIdProofNote("");
    } else {
      setGuestName("");
      setGuestPhone("");
      setGuests(2);
      setExpectedCheckoutDate(tomorrowIso());
      setAdvancePaid(0);
      setIdProofNote("");
    }
  }

  async function handleQuickCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItem) return;
    setActionErr(null);

    const res = await runAction({
      action: "check_in",
      roomNumber: selectedItem.room.number,
      bookingId: selectedItem.reservedBooking?.id,
      guestName,
      guestPhone,
      guests,
      expectedCheckoutDate,
      idProofNote,
      advancePaid,
    });

    if (!res.ok) {
      setActionErr(res.error);
      return;
    }
    setToast(`Checked in ${guestName} to Room ${selectedItem.room.number} (now BLUE).`);
  }

  async function handleCheckOut() {
    if (!selectedItem?.activeStay) return;
    setActionErr(null);

    const res = await runAction<{ bill: BillRecord | null }>({
      action: "check_out",
      stayId: selectedItem.activeStay.id,
      paymentMode: checkoutPaymentMode,
    });

    if (!res.ok) {
      setActionErr(res.error);
      return;
    }
    if (res.data.bill) {
      setGeneratedBill(res.data.bill);
      setToast(
        `Checked out Room ${selectedItem.room.number} — GST Invoice ${res.data.bill.invoiceNumber} settled & room flagged RED for cleaning!`
      );
    } else {
      // Monthly Room (PG): no nightly tariff and no unbilled consumption — nothing to invoice.
      setCheckedOutMonthly(true);
      setToast(
        `Checked out Room ${selectedItem.room.number} (Monthly Room — rental managed separately by owner). Room flagged RED for cleaning.`
      );
    }
  }

  async function handleMarkHousekeeping(status: "clean" | "dirty") {
    if (!selectedItem) return;
    setActionErr(null);
    const res = await runAction({
      action: "set_housekeeping",
      roomNumber: selectedItem.room.number,
      housekeeping: status,
    });
    if (!res.ok) {
      setActionErr(res.error);
      return;
    }
    setToast(
      status === "clean"
        ? `Room ${selectedItem.room.number} marked CLEAN — status is now GREEN!`
        : `Room ${selectedItem.room.number} flagged RED for housekeeping.`
    );
  }

  if (loading && !snapshot) {
    return (
      <div className="card-premium p-8 text-sm text-sand-200">
        Loading 18-room board…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load room board."}
      </div>
    );
  }

  const filteredRooms = snapshot.roomBoard.filter((item) => {
    if (statusFilter !== "all" && item.derivedStatus !== statusFilter) return false;
    if (catFilter !== "all" && item.category.slug !== catFilter) return false;
    return true;
  });

  const floors = [1, 2, 3];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Derived Room State · Never Typed Manually</p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            Visual Room Board
          </h1>
          <p className="mt-1 text-sm text-sand-200">
            18 rooms across three floors — First Floor 101–104 · Second Floor 201–205 ·
            Third Floor 301–309. Tap any room card to check in, check out with GST billing,
            or update housekeeping.
          </p>
        </div>

        {/* Category Filter — dynamic, includes the staff-only Monthly Room */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCatFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              catFilter === "all"
                ? "bg-gold-500 text-[#faf7f2]"
                : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
            }`}
          >
            All 18 Rooms
          </button>
          {snapshot.categories.map((c) => {
            const count = snapshot.roomBoard.filter(
              (r) => r.category.slug === c.slug
            ).length;
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => setCatFilter(c.slug)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  catFilter === c.slug
                    ? "bg-gold-500 text-[#faf7f2]"
                    : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
                }`}
              >
                {c.shortName} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            statusFilter === "all"
              ? "bg-sand-50 text-[#faf7f2]"
              : "border hairline bg-ink-900 text-sand-200"
          }`}
        >
          All Statuses ({snapshot.roomBoard.length})
        </button>
        {(
          [
            "available",
            "occupied",
            "cleaning",
            "cleaning_in_progress",
            "maintenance",
            "reserved",
          ] as DerivedRoomStatus[]
        ).map((st) => {
          const count = snapshot.roomBoard.filter((r) => r.derivedStatus === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? STATUS_BADGE[st].pillClass
                  : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  statusFilter === st ? "bg-white" : STATUS_BADGE[st].dotClass
                }`}
              />
              {STATUS_BADGE[st].title} ({count})
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-status-available/40 bg-status-available/10 px-4 py-3 text-xs font-medium text-sand-50">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-status-available" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-4 w-4 text-sand-300" />
          </button>
        </div>
      )}

      {/* Floor-by-Floor Visual Grid — 4 / 5 / 9 rooms */}
      <div className="space-y-6">
        {floors.map((floorNum) => {
          const floorRooms = filteredRooms.filter((r) => r.room.floor === floorNum);
          if (floorRooms.length === 0) return null;
          const totalOnFloor = snapshot.roomBoard.filter(
            (r) => r.room.floor === floorNum
          ).length;
          const compact = totalOnFloor > 6;
          const gridClass = compact
            ? "grid-cols-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9"
            : totalOnFloor === 5
              ? "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
              : "grid-cols-2 sm:grid-cols-4";

          return (
            <section key={floorNum} className="card-premium p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b hairline pb-3">
                <h2 className="font-display text-lg text-sand-50">
                  {FLOOR_LABELS[floorNum] ?? `Floor ${floorNum}`}{" "}
                  <span className="ml-1 font-sans text-xs font-normal text-sand-300">
                    {floorRooms[0]?.room.number}–{floorRooms[floorRooms.length - 1]?.room.number}
                  </span>
                </h2>
                <span className="text-xs text-sand-300">
                  {floorRooms.length} of {totalOnFloor} rooms shown
                </span>
              </div>

              <div className={`grid gap-3.5 ${gridClass}`}>
                {floorRooms.map((item) => {
                  const meta = STATUS_BADGE[item.derivedStatus];
                  const isMonthly = item.category.slug === "monthly-pg";
                  return (
                    <button
                      key={item.room.id}
                      type="button"
                      onClick={() => openRoomDrawer(item)}
                      className={`flex flex-col justify-between rounded-2xl border text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                        compact ? "p-3" : "p-4"
                      } ${meta.cardClass}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`font-display font-bold text-sand-50 ${
                              compact ? "text-xl" : "text-2xl"
                            }`}
                          >
                            {item.room.number}
                          </span>
                          <span
                            className={`rounded-full font-bold uppercase tracking-wider ${meta.pillClass} ${
                              compact ? "px-1.5 py-0.5 text-[8px]" : "px-2.5 py-0.5 text-[10px]"
                            }`}
                          >
                            {meta.short}
                          </span>
                        </div>
                        <p
                          className={`mt-1 font-semibold text-sand-100 ${
                            compact ? "text-[11px]" : "text-xs"
                          }`}
                        >
                          {item.category.shortName}
                        </p>
                        {!compact && (
                          <p className="text-[11px] text-sand-300">
                            {isMonthly
                              ? "Owner-managed rental"
                              : `₹${item.category.pricePerNight}/night`}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 border-t border-current/15 pt-2.5 text-xs">
                        {item.activeStay ? (
                          <div>
                            <p className="truncate font-semibold text-sand-50">
                              {item.activeStay.guestName}
                            </p>
                            {!compact && (
                              <p className="text-[11px] text-sand-200">
                                Out: {item.activeStay.expectedCheckoutDate}
                              </p>
                            )}
                            {!compact && item.unbilledRoomOrdersTotal > 0 && (
                              <p className="mt-1 text-[11px] font-semibold text-gold-300">
                                + ₹{item.unbilledRoomOrdersTotal} food folio
                              </p>
                            )}
                          </div>
                        ) : item.pgOccupantName !== undefined || (isMonthly && item.room.pgOccupied) ? (
                          <div>
                            <p className="truncate font-semibold text-sand-50">
                              {item.pgOccupantName || "PG Resident"}
                            </p>
                            {!compact && (
                              <p className="text-[11px] text-sand-200">
                                Monthly PG · Long-stay occupant
                              </p>
                            )}
                          </div>
                        ) : item.derivedStatus === "cleaning" ? (
                          <p className="font-semibold text-status-cleaning">
                            Tap to Mark Clean →
                          </p>
                        ) : item.reservedBooking ? (
                          <div>
                            <p className="truncate font-semibold text-sand-50">
                              {item.reservedBooking.guestName}
                            </p>
                            {!compact && (
                              <p className="text-[11px] text-sand-200">
                                {item.reservedBooking.reference} · Check In →
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="font-medium text-status-available">
                            {isMonthly ? "Vacant — Monthly PG" : "Ready for Walk-In →"}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Room Inspector & Action Modal — premium veil: espresso-tinted blur,
          solid ivory panel floating in with a soft scale/rise. Closes on
          backdrop click or Escape. */}
      {selectedItem && (
        <div
          className="modal-veil fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedRoomNum(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Room ${selectedItem.room.number} details`}
            className="modal-panel max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-gold-500/25 bg-ink-950 p-6 sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span
                  className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${STATUS_BADGE[selectedItem.derivedStatus].pillClass}`}
                >
                  {STATUS_BADGE[selectedItem.derivedStatus].title}
                </span>
                <h2 className="mt-2 font-display text-3xl text-sand-50">
                  Room {selectedItem.room.number} · {selectedItem.category.name}
                </h2>
                {selectedItem.category.slug === "monthly-pg" &&
                  selectedItem.room.pgOccupied &&
                  selectedItem.room.residentName && (
                    <p className="mt-1 text-sm font-semibold text-gold-300">
                      Resident: {selectedItem.room.residentName}
                    </p>
                  )}
                <p className="text-xs text-sand-200">
                  {FLOOR_LABELS[selectedItem.room.floor]} ·{" "}
                  {selectedItem.category.slug === "monthly-pg" ? (
                    <span className="font-semibold text-gold-300">
                      Monthly rental managed separately by the owner — no nightly tariff
                    </span>
                  ) : (
                    <>
                      ₹{selectedItem.category.pricePerNight} / night
                    </>
                  )}{" "}
                  · Up to {selectedItem.category.capacity} guests
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRoomNum(null)}
                className="rounded-full border hairline bg-ink-900 p-2 text-sand-200 hover:bg-ink-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {actionErr && (
              <p className="mt-4 rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-3.5 py-2.5 text-xs text-status-cleaning">
                {actionErr}
              </p>
            )}

            {/* CASE 1: CLEANING (RED) */}
            {selectedItem.derivedStatus === "cleaning" && (
              <div className="mt-6 space-y-4 rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-5">
                <p className="text-sm font-semibold text-sand-50">
                  Housekeeping Required After Check-Out
                </p>
                <p className="text-xs leading-relaxed text-sand-200">
                  Room {selectedItem.room.number} automatically turned RED on guest check-out.
                  Once fresh linen, towels, and toiletries are verified, mark it clean to
                  return it to GREEN availability.
                </p>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() => handleMarkHousekeeping("clean")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-status-available px-6 py-3.5 text-sm font-semibold text-[#faf7f2] transition hover:opacity-95 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {actionBusy ? "Updating…" : "Mark Room as Clean (Turn GREEN)"}
                </button>
              </div>
            )}

            {/* CASE 2: OCCUPIED (BLUE) */}
            {selectedItem.derivedStatus === "occupied" && selectedItem.activeStay && (
              <div className="mt-6 space-y-4">
                <div className="space-y-2 rounded-2xl border hairline bg-ink-900 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-lg font-semibold text-sand-50">
                      {selectedItem.activeStay.guestName}
                    </span>
                    <a
                      href={`tel:${selectedItem.activeStay.guestPhone}`}
                      className="inline-flex items-center gap-1 font-semibold text-gold-300 underline"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {selectedItem.activeStay.guestPhone}
                    </a>
                  </div>
                  <p className="text-sand-200">
                    Checked in:{" "}
                    {new Date(selectedItem.activeStay.checkInAt).toLocaleString()} · Expected
                    checkout: <strong>{selectedItem.activeStay.expectedCheckoutDate}</strong>
                  </p>
                  {selectedItem.activeStay.idProofNote && (
                    <p className="text-sand-300">ID: {selectedItem.activeStay.idProofNote}</p>
                  )}
                  <div className="flex flex-wrap justify-between gap-2 border-t hairline pt-2">
                    <span>
                      Advance Paid: <strong>₹{selectedItem.activeStay.advancePaid}</strong>
                    </span>
                    <span>
                      Unbilled Room Service:{" "}
                      <strong className="text-gold-300">
                        ₹{selectedItem.unbilledRoomOrdersTotal}
                      </strong>
                    </span>
                  </div>
                  {selectedItem.category.slug === "monthly-pg" && (
                    <p className="rounded-lg bg-gold-500/10 px-3 py-2 text-[11px] font-medium text-gold-300">
                      Monthly Room (PG) — the rental is settled directly with the owner.
                      Check-out here invoices only unbilled room-service dining; no nightly
                      tariff is generated.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/order/R${selectedItem.room.number}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/45 px-4 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10"
                  >
                    <UtensilsCrossed className="h-3.5 w-3.5" /> Open Room QR Menu (R
                    {selectedItem.room.number})
                  </Link>
                </div>

                <div className="space-y-3 rounded-2xl border hairline bg-ink-900 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gold-400">
                    One-Click Check-Out
                    {selectedItem.category.slug === "monthly-pg"
                      ? " (Monthly — No Nightly Tariff)"
                      : " & GST Settlement"}
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-sand-200">
                      Settlement Payment Mode
                    </label>
                    <select
                      value={checkoutPaymentMode}
                      onChange={(e) =>
                        setCheckoutPaymentMode(
                          e.target.value as Exclude<BillPaymentMode, "room_charge">
                        )
                      }
                      className="field-input mt-1"
                    >
                      <option value="upi">UPI (QR / GPay / PhonePe)</option>
                      <option value="cash">Cash at Front Desk</option>
                      <option value="card">Debit / Credit Card</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleCheckOut}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold-500 px-6 py-3 text-sm font-semibold text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {actionBusy
                      ? "Settling Folio…"
                      : selectedItem.category.slug === "monthly-pg"
                        ? "Complete Check-Out & Flag RED"
                        : "Complete Check-Out, Settle Bill & Flag RED"}
                  </button>
                </div>
              </div>
            )}

            {/* Generated Invoice Banner right after Checkout */}
            {generatedBill && (
              <div className="mt-4 rounded-2xl border border-status-available/40 bg-status-available/10 p-4 text-xs">
                <p className="font-semibold text-sand-50">
                  GST Invoice {generatedBill.invoiceNumber} Generated (₹
                  {generatedBill.total.toFixed(2)})
                </p>
                <p className="mt-1 text-sand-200">
                  Room {selectedItem.room.number} is now RED (awaiting housekeeping).{" "}
                  <Link
                    href={`/portal/billing?invoice=${generatedBill.invoiceNumber}`}
                    className="font-semibold text-gold-300 underline"
                  >
                    Open Printable GST Invoice →
                  </Link>
                </p>
              </div>
            )}

            {checkedOutMonthly && (
              <div className="mt-4 rounded-2xl border border-status-available/40 bg-status-available/10 p-4 text-xs">
                <p className="font-semibold text-sand-50">
                  Monthly Room check-out complete — no invoice generated.
                </p>
                <p className="mt-1 text-sand-200">
                  The monthly rental is managed separately by the owner and is never part of
                  automated billing or revenue. Room {selectedItem.room.number} is now RED
                  for housekeeping.
                </p>
              </div>
            )}

            {/* CASE 3: AVAILABLE (GREEN) OR RESERVED (YELLOW) -> CHECK-IN FORM */}
            {(selectedItem.derivedStatus === "available" ||
              selectedItem.derivedStatus === "reserved") && (
              <form onSubmit={handleQuickCheckIn} className="mt-6 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg text-sand-50">
                    {selectedItem.reservedBooking
                      ? `Check In Reserved Guest (${selectedItem.reservedBooking.reference})`
                      : "Instant Walk-In Check-In"}
                  </h3>
                  {selectedItem.derivedStatus === "available" && (
                    <button
                      type="button"
                      onClick={() => handleMarkHousekeeping("dirty")}
                      className="text-[11px] font-semibold text-status-cleaning underline"
                    >
                      Flag Dirty (RED)
                    </button>
                  )}
                </div>

                {selectedItem.category.slug === "monthly-pg" && (
                  <p className="rounded-xl border border-gold-500/40 bg-gold-500/10 px-3.5 py-2.5 text-xs text-gold-300">
                    <strong>Monthly Room (PG)</strong> — no nightly rate applies. Record the
                    guest details here; the monthly rental is arranged separately with the
                    owner.
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Guest Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Full name as on ID"
                      className="field-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="field-input mt-1"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Guests (Max {selectedItem.category.capacity})
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={selectedItem.category.capacity}
                      value={guests}
                      onChange={(e) => setGuests(Number(e.target.value))}
                      className="field-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Check-Out Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={expectedCheckoutDate}
                      onChange={(e) => setExpectedCheckoutDate(e.target.value)}
                      className="field-input mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Advance Paid (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={advancePaid}
                      onChange={(e) => setAdvancePaid(Number(e.target.value))}
                      className="field-input mt-1"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Government ID Verification Note
                  </label>
                  <input
                    type="text"
                    value={idProofNote}
                    onChange={(e) => setIdProofNote(e.target.value)}
                    placeholder="e.g. Aadhaar / Passport / Driving Licence verified"
                    className="field-input mt-1"
                  />
                </div>

                <button
                  type="submit"
                  disabled={actionBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-status-occupied px-6 py-3.5 text-sm font-semibold text-[#faf7f2] hover:opacity-95 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  {actionBusy
                    ? "Checking In…"
                    : `Confirm Check-In to Room ${selectedItem.room.number} (Turn BLUE)`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalRoomBoardPage() {
  return (
    <Suspense
      fallback={
        <div className="card-premium p-8 text-sm text-sand-200">
          Loading Room Board…
        </div>
      }
    >
      <RoomBoardInner />
    </Suspense>
  );
}
