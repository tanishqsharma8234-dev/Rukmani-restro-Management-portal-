"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Phone,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import type { BookingRecord, BookingSource, PaymentStatus } from "@/lib/pms-types";

function isoToday(): string {
  return new Date().toISOString().split("T")[0];
}
function isoPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function CheckInDeskInner() {
  const searchParams = useSearchParams();
  const focusBookingId = searchParams.get("bookingId");

  const { snapshot, loading, error, actionBusy, runAction } = usePortalState(5000);
  const [query, setQuery] = useState("");
  const [statusTab, setStatusTab] = useState<"all" | BookingRecord["status"]>("confirmed");
  const [assigningBookingId, setAssigningBookingId] = useState<string | null>(
    focusBookingId
  );
  const [selectedRoomNumber, setSelectedRoomNumber] = useState("");
  const [idProofNote, setIdProofNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Manual phone/walk-in booking form
  const [newGuestName, setNewGuestName] = useState("");
  const [newGuestPhone, setNewGuestPhone] = useState("");
  const [newCategorySlug, setNewCategorySlug] = useState<
    "deluxe-non-ac" | "executive-ac" | "monthly-pg"
  >("executive-ac");
  const [newCheckIn, setNewCheckIn] = useState(isoToday());
  const [newCheckOut, setNewCheckOut] = useState(isoPlus(1));
  const [newGuests, setNewGuests] = useState(2);
  const [newSource, setNewSource] = useState<BookingSource>("phone");
  const [newAdvance, setNewAdvance] = useState(0);
  const [newSpecial, setNewSpecial] = useState("");

  const checkedInBookingIds = useMemo(
    () =>
      new Set(
        (snapshot?.stays ?? [])
          .filter((s) => s.status === "checked_in" && s.bookingId)
          .map((s) => s.bookingId as string)
      ),
    [snapshot?.stays]
  );

  const assigningBooking = useMemo(
    () => snapshot?.bookings.find((b) => b.id === assigningBookingId),
    [snapshot?.bookings, assigningBookingId]
  );

  const cleanCandidateRooms = useMemo(() => {
    if (!snapshot || !assigningBooking) return [];
    return snapshot.roomBoard.filter(
      (r) =>
        r.category.slug === assigningBooking.categorySlug &&
        (r.derivedStatus === "available" || r.derivedStatus === "reserved")
    );
  }, [snapshot, assigningBooking]);

  async function handleAssignAndCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!assigningBooking) return;
    const targetRoom = selectedRoomNumber || cleanCandidateRooms[0]?.room.number;
    if (!targetRoom) {
      setErrMsg("No clean rooms available in this category. Clean a RED room first.");
      return;
    }

    setErrMsg(null);
    const res = await runAction({
      action: "check_in",
      roomNumber: targetRoom,
      bookingId: assigningBooking.id,
      guestName: assigningBooking.guestName,
      guestPhone: assigningBooking.guestPhone,
      guests: assigningBooking.guests,
      expectedCheckoutDate: assigningBooking.checkOut,
      idProofNote,
      advancePaid: assigningBooking.advancePaid,
    });

    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    setToast(
      `Checked in ${assigningBooking.guestName} (${assigningBooking.reference}) into Room ${targetRoom}.`
    );
    setAssigningBookingId(null);
    setSelectedRoomNumber("");
    setIdProofNote("");
  }

  async function handleCreateManualBooking(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);

    const res = await runAction<{ booking: BookingRecord }>({
      action: "create_staff_booking",
      guestName: newGuestName,
      guestPhone: newGuestPhone,
      categorySlug: newCategorySlug,
      checkIn: newCheckIn,
      checkOut: newCheckOut,
      guests: newGuests,
      source: newSource,
      advancePaid: newAdvance,
      specialRequests: newSpecial,
    });

    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }

    setToast(`Created reservation ${res.data.booking.reference} for ${newGuestName}.`);
    setNewGuestName("");
    setNewGuestPhone("");
    setNewAdvance(0);
    setNewSpecial("");
  }

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading bookings &amp; check-in desk…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load reservations."}
      </div>
    );
  }

  const filteredBookings = snapshot.bookings.filter((b) => {
    if (statusTab !== "all" && b.status !== statusTab) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      return (
        b.guestName.toLowerCase().includes(q) ||
        b.reference.toLowerCase().includes(q) ||
        b.guestPhone.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
          Reservations · Separate Booking &amp; Payment States
        </p>
        <h1 className="mt-1 font-display text-3xl text-sand-50">
          Bookings &amp; Front-Desk Check-In
        </h1>
        <p className="mt-1 text-sm text-sand-200">
          Website bookings appear here automatically. Assign a clean room on arrival or log
          phone &amp; external bookings with server-enforced availability checks.
        </p>
      </div>

      {/* Front-desk day summary — fills the desk with at-a-glance context */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: "Arriving Today",
            value: snapshot.bookings.filter(
              (b) =>
                b.status === "confirmed" &&
                b.checkIn <= new Date().toISOString().split("T")[0] &&
                !checkedInBookingIds.has(b.id)
            ).length,
            hint: "awaiting room assignment",
          },
          {
            label: "In-House Guests",
            value: snapshot.stays.filter((st) => st.status === "checked_in").length,
            hint: "rooms currently occupied",
          },
          {
            label: "Departures Due",
            value: snapshot.stays.filter(
              (st) =>
                st.status === "checked_in" &&
                st.expectedCheckoutDate <= new Date().toISOString().split("T")[0]
            ).length,
            hint: "checkouts expected today",
          },
          {
            label: "Confirmed Upcoming",
            value: snapshot.bookings.filter(
              (b) =>
                b.status === "confirmed" &&
                b.checkIn > new Date().toISOString().split("T")[0]
            ).length,
            hint: "future reservations",
          },
        ].map((chip) => (
          <div key={chip.label} className="card-premium p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sand-300">
              {chip.label}
            </p>
            <p className="stat-figure mt-1.5">{chip.value}</p>
            <p className="mt-0.5 text-[11px] text-sand-300">{chip.hint}</p>
          </div>
        ))}
      </div>

      {toast && (
        <div className="flex items-center justify-between rounded-2xl border border-status-available/40 bg-status-available/10 px-4 py-3 text-xs font-medium text-sand-50">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-status-available" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="h-4 w-4 text-sand-300" />
          </button>
        </div>
      )}

      {errMsg && (
        <p className="rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-4 py-3 text-xs text-status-cleaning">
          {errMsg}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Reservations List */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(["confirmed", "completed", "cancelled", "no_show", "all"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusTab(st)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize ${
                      statusTab === st
                        ? "bg-gold-500 text-[#faf7f2]"
                        : "border hairline bg-ink-900 text-sand-200"
                    }`}
                  >
                    {st.replace("_", " ")}
                  </button>
                )
              )}
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sand-300" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guest, phone, RUK-…"
                className="w-full rounded-xl border hairline bg-ink-900 py-2 pl-9 pr-3 text-xs text-sand-50"
              />
            </div>
          </div>

          <div className="space-y-3">
            {filteredBookings.length === 0 ? (
              <div className="rounded-2xl border hairline bg-ink-900 p-6 text-xs text-sand-300">
                No reservations match the current filter.
              </div>
            ) : (
              filteredBookings.map((b) => {
                const alreadyCheckedIn = checkedInBookingIds.has(b.id);
                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border hairline bg-ink-900 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-lg font-semibold text-sand-50">
                            {b.guestName}
                          </span>
                          <span className="rounded-md bg-ink-800 px-2 py-0.5 text-[11px] font-mono font-semibold text-gold-300">
                            {b.reference}
                          </span>
                          <span className="rounded-full border hairline px-2 py-0.5 text-[10px] uppercase tracking-wider text-sand-300">
                            {b.source.replace("_", " ")}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-sand-200">
                          {b.categorySlug === "executive-ac"
                            ? "Executive AC Room"
                            : b.categorySlug === "monthly-pg"
                              ? "Monthly Room (PG)"
                              : "Executive Non-AC Room"}{" "}
                          · <strong>{b.checkIn}</strong> → <strong>{b.checkOut}</strong> ·{" "}
                          {b.guests} guest{b.guests > 1 ? "s" : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span className="rounded-full bg-status-available/15 px-2.5 py-0.5 text-status-available capitalize">
                          Booking: {b.status.replace("_", " ")}
                        </span>
                        <select
                          value={b.paymentStatus}
                          disabled={actionBusy}
                          onChange={(e) =>
                            runAction({
                              action: "update_booking",
                              bookingId: b.id,
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                          aria-label="Payment status"
                          className="rounded-full border hairline bg-ink-950 px-2.5 py-0.5 text-[11px] font-semibold text-gold-300"
                        >
                          <option value="unpaid">Payment: Unpaid</option>
                          <option value="partially_paid">Payment: Partial</option>
                          <option value="paid">Payment: Paid</option>
                          <option value="refunded">Payment: Refunded</option>
                        </select>
                      </div>
                    </div>

                    {b.specialRequests && (
                      <p className="rounded-xl bg-ink-950 px-3 py-2 text-xs text-sand-200">
                        Guest Note: “{b.specialRequests}”
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t hairline pt-3 text-xs">
                      <a
                        href={`tel:${b.guestPhone}`}
                        className="inline-flex items-center gap-1 font-medium text-sand-200 hover:text-gold-300"
                      >
                        <Phone className="h-3.5 w-3.5 text-gold-400" /> {b.guestPhone}
                      </a>

                      <div className="flex flex-wrap items-center gap-2">
                        {alreadyCheckedIn ? (
                          <span className="rounded-full bg-status-occupied/15 px-3 py-1 font-semibold text-status-occupied">
                            Checked In (Room {b.assignedRoomNumber})
                          </span>
                        ) : b.status === "confirmed" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningBookingId(b.id);
                                setSelectedRoomNumber("");
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-gold-500 px-4 py-1.5 font-semibold text-[#faf7f2] hover:bg-gold-600"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" /> Assign Room &amp;
                              Check In
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                runAction({
                                  action: "update_booking",
                                  bookingId: b.id,
                                  status: "cancelled",
                                })
                              }
                              className="rounded-full border hairline px-3 py-1.5 text-sand-300 hover:text-status-cleaning"
                            >
                              Cancel
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Record Phone / Walk-In / External Booking */}
        <section className="lg:col-span-5">
          <div className="rounded-2xl border hairline bg-ink-900 p-6">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-gold-400" />
              <h2 className="font-display text-xl text-sand-50">
                Log Phone / External Reservation
              </h2>
            </div>
            <p className="mt-1 text-xs text-sand-200">
              Validates real-time category capacity so staff never overbook across website +
              offline channels.
            </p>

            <form onSubmit={handleCreateManualBooking} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Guest Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="e.g. Arvind Meena"
                  className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={newGuestPhone}
                    onChange={(e) => setNewGuestPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Booking Channel
                  </label>
                  <select
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value as BookingSource)}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  >
                    <option value="phone">Phone Call</option>
                    <option value="walk_in">Front Desk Enquiry</option>
                    <option value="external">External / Travel Agent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Room Category
                </label>
                <select
                  value={newCategorySlug}
                  onChange={(e) =>
                    setNewCategorySlug(
                      e.target.value as "deluxe-non-ac" | "executive-ac" | "monthly-pg"
                    )
                  }
                  className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                >
                  {snapshot.categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                      {c.pricePerNight === null
                        ? " — owner-managed rental"
                        : ` — ₹${c.pricePerNight}/night`}
                    </option>
                  ))}
                </select>
                {newCategorySlug === "monthly-pg" && (
                  <p className="mt-2 rounded-xl border border-gold-500/40 bg-gold-500/10 px-3 py-2 text-[11px] leading-relaxed text-gold-300">
                    <strong>Monthly Room (PG)</strong> — no nightly rate is calculated and
                    nothing is auto-billed. The monthly rental is arranged separately with
                    the owner; occupancy still counts on the room board.
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Check-In Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newCheckIn}
                    onChange={(e) => setNewCheckIn(e.target.value)}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Check-Out Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={newCheckOut}
                    onChange={(e) => setNewCheckOut(e.target.value)}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Guests (Max 2)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={2}
                    value={newGuests}
                    onChange={(e) => setNewGuests(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Advance Received (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newAdvance}
                    onChange={(e) => setNewAdvance(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Special Requests / Arrival Time
                </label>
                <input
                  type="text"
                  value={newSpecial}
                  onChange={(e) => setNewSpecial(e.target.value)}
                  placeholder="e.g. Late arrival from Delhi around 10 PM"
                  className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                />
              </div>

              <button
                type="submit"
                disabled={actionBusy}
                className="w-full rounded-full bg-gold-500 px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
              >
                {actionBusy ? "Validating Availability…" : "Confirm & Block Room Inventory"}
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Assign Clean Room Modal */}
      {assigningBooking && (
        <div className="modal-veil fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="modal-panel w-full max-w-md rounded-3xl border border-gold-500/25 bg-ink-950 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-sand-50">
                Check In {assigningBooking.guestName}
              </h2>
              <button
                type="button"
                onClick={() => setAssigningBookingId(null)}
                className="rounded-full border hairline bg-ink-900 p-2 text-sand-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-sand-200">
              Booking <strong>{assigningBooking.reference}</strong> ·{" "}
              {assigningBooking.categorySlug === "executive-ac"
                ? "Executive AC"
                : assigningBooking.categorySlug === "monthly-pg"
                  ? "Monthly Room (PG)"
                  : "Executive Non-AC"}
            </p>

            <form onSubmit={handleAssignAndCheckIn} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Select Clean Room
                </label>
                <select
                  value={selectedRoomNumber || cleanCandidateRooms[0]?.room.number || ""}
                  onChange={(e) => setSelectedRoomNumber(e.target.value)}
                  className="mt-1 w-full rounded-xl border hairline bg-ink-900 px-3 py-2.5 text-sm text-sand-50"
                >
                  {cleanCandidateRooms.map((r) => (
                    <option key={r.room.number} value={r.room.number}>
                      Room {r.room.number} (Floor {r.room.floor})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  ID Verification Note
                </label>
                <input
                  type="text"
                  value={idProofNote}
                  onChange={(e) => setIdProofNote(e.target.value)}
                  placeholder="e.g. Aadhaar verified at desk"
                  className="mt-1 w-full rounded-xl border hairline bg-ink-900 px-3 py-2 text-sm text-sand-50"
                />
              </div>

              <button
                type="submit"
                disabled={actionBusy || cleanCandidateRooms.length === 0}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-status-occupied px-5 py-3 text-sm font-semibold text-[#faf7f2] hover:opacity-95 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                Complete Check-In (Turn Room BLUE)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalCheckInPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
          Loading Check-In Desk…
        </div>
      }
    >
      <CheckInDeskInner />
    </Suspense>
  );
}
