"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Receipt,
  ShieldCheck,
  X,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import { portalFetch } from "@/components/portal/client-session";
import { HOTEL } from "@/lib/hotel-data";
import type { BillPaymentMode, BillRecord } from "@/lib/pms-types";

function todayIso(): string {
  return new Date().toISOString().split("T")[0];
}

function BillingInner() {
  const searchParams = useSearchParams();
  const focusInvoice = searchParams.get("invoice");

  const { snapshot, loading, error, actionBusy, refresh, runAction } = usePortalState(5000);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState(todayIso());
  const [dateTo, setDateTo] = useState(todayIso());
  const [checkoutModes, setCheckoutModes] = useState<
    Record<string, Exclude<BillPaymentMode, "room_charge">>
  >({});
  const [toast, setToast] = useState<string | null>(null);

  const focusedOrSelectedBill: BillRecord | null = useMemo(() => {
    if (!snapshot) return null;
    if (selectedBillId) {
      return snapshot.bills.find((b) => b.id === selectedBillId) ?? null;
    }
    if (focusInvoice) {
      return snapshot.bills.find((b) => b.invoiceNumber === focusInvoice) ?? null;
    }
    return null;
  }, [snapshot, selectedBillId, focusInvoice]);

  async function handleQuickStayCheckout(stayId: string) {
    const mode = checkoutModes[stayId] || "upi";
    const res = await runAction<{ bill: BillRecord | null }>({
      action: "check_out",
      stayId,
      paymentMode: mode,
    });
    if (res.ok) {
      if (res.data.bill) {
        setSelectedBillId(res.data.bill.id);
        setToast(
          `Settled ${res.data.bill.invoiceNumber} (₹${res.data.bill.total.toFixed(2)}) & flagged room RED for housekeeping.`
        );
      } else {
        setToast(
          "Monthly Room checked out — no invoice generated (rental managed separately by owner). Room flagged RED for housekeeping."
        );
      }
    }
  }

  async function triggerExport(format: "xml" | "csv") {
    const url = `/api/portal/tally-export?dateFrom=${encodeURIComponent(
      dateFrom
    )}&dateTo=${encodeURIComponent(dateTo)}&format=${format}`;
    // fetch + blob download so the session header works even when the
    // browser blocks third-party cookies inside the embedded preview.
    const res = await portalFetch(url);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setToast(body.error || "Tally export failed.");
      return;
    }
    const blob = await res.blob();
    const disposition = res.headers.get("content-disposition") || "";
    const match = disposition.match(/filename="?([^";]+)"?/);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = match?.[1] || `rukmani-tally-export.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    setToast("Tally export downloaded.");
    void refresh();
  }

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading GST Billing &amp; Tally Prime Export…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load billing data."}
      </div>
    );
  }

  const activeStays = snapshot.stays.filter((s) => s.status === "checked_in");
  const totalRevenue = snapshot.bills.reduce((s, b) => s + b.total, 0);
  const totalTax = snapshot.bills.reduce((s, b) => s + b.tax, 0);

  return (
    <div className="space-y-8">
      {/* Screen-only Controls (Hidden when printing an invoice) */}
      <div className="space-y-8 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
              SAC 996311 &amp; 996331 · Local Tally Prime Integration
            </p>
            <h1 className="mt-1 font-display text-3xl text-sand-50">
              GST Billing, Room Folios &amp; Tally Export
            </h1>
            <p className="mt-1 text-sm text-sand-200">
              Settle room check-out folios (sweeping room-service charges automatically), print
              tax invoices, and download offline Tally Prime XML / CSV vouchers.
            </p>
          </div>

          <div className="flex gap-4 rounded-2xl border hairline bg-ink-900 px-5 py-3 text-xs">
            <div>
              <span className="text-sand-300">Settled Gross</span>
              <p className="font-display text-xl font-bold text-sand-50">
                ₹{totalRevenue.toFixed(2)}
              </p>
            </div>
            <div className="border-l hairline pl-4">
              <span className="text-sand-300">Output GST (CGST+SGST)</span>
              <p className="font-display text-xl font-bold text-gold-300">
                ₹{totalTax.toFixed(2)}
              </p>
            </div>
          </div>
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

        {/* Active Room Folios Awaiting Check-Out */}
        <section className="rounded-2xl border hairline bg-ink-900 p-6">
          <h2 className="font-display text-xl text-sand-50">
            Active Room Folios ({activeStays.length} Occupied)
          </h2>
          <p className="mt-1 text-xs text-sand-200">
            Checking out automatically sweeps all unbilled in-room QR/POS dining orders into a
            combined GST invoice and turns the room RED for housekeeping.
          </p>

          {activeStays.length === 0 ? (
            <p className="mt-4 text-xs text-sand-300">No active checked-in rooms right now.</p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {activeStays.map((st) => {
                const boardItem = snapshot.roomBoard.find(
                  (r) => r.room.number === st.roomNumber
                );
                const foodTotal = boardItem?.unbilledRoomOrdersTotal ?? 0;

                return (
                  <div
                    key={st.id}
                    className="flex flex-col justify-between rounded-2xl border hairline bg-ink-950 p-4 space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold text-sand-50">
                          Room {st.roomNumber} · {st.guestName}
                        </span>
                        <span className="rounded-full bg-status-occupied/15 px-2.5 py-0.5 text-[11px] font-semibold text-status-occupied">
                          Occupied
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-sand-200">
                        {st.ratePerNight === null ? (
                          <span className="font-semibold text-gold-300">
                            Monthly Room (PG) — owner-managed rental, no nightly rate
                          </span>
                        ) : (
                          <>Rate: ₹{st.ratePerNight}/night</>
                        )}{" "}
                        · Unbilled Room Dining: <strong>₹{foodTotal}</strong> · Advance: ₹
                        {st.advancePaid}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        value={checkoutModes[st.id] || "upi"}
                        onChange={(e) =>
                          setCheckoutModes((prev) => ({
                            ...prev,
                            [st.id]: e.target.value as Exclude<
                              BillPaymentMode,
                              "room_charge"
                            >,
                          }))
                        }
                        aria-label="Payment mode"
                        className="rounded-xl border hairline bg-ink-900 px-3 py-2 text-xs text-sand-50"
                      >
                        <option value="upi">UPI</option>
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                      </select>

                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleQuickStayCheckout(st.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gold-500 px-4 py-2 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
                      >
                        <Receipt className="h-3.5 w-3.5" />{" "}
                        {st.ratePerNight === null
                          ? "Check Out (No Auto-Invoice)"
                          : "Settle Folio & Check Out"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Owner-Only Offline Tally Prime Export Panel */}
        {snapshot.user.role === "owner" && (
          <section className="rounded-2xl border border-gold-500/45 bg-ink-900 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-gold-400" />
                  <h2 className="font-display text-xl text-sand-50">
                    Offline Tally Prime Export (Owner Only)
                  </h2>
                </div>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-sand-200">
                  Security architecture: Tally stays 100% local on your hotel office PC (port
                  never exposed to the internet). Export daily sales vouchers below and import
                  via <strong>Tally Prime → Import → Transactions</strong>.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  From Date
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="mt-1 rounded-xl border hairline bg-ink-950 px-3 py-2 text-xs text-sand-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-sand-200">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="mt-1 rounded-xl border hairline bg-ink-950 px-3 py-2 text-xs text-sand-50"
                />
              </div>

              <button
                type="button"
                onClick={() => triggerExport("xml")}
                className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
              >
                <FileText className="h-4 w-4" /> Download Tally Prime XML
              </button>

              <button
                type="button"
                onClick={() => triggerExport("csv")}
                className="inline-flex items-center gap-2 rounded-full border border-gold-500/45 bg-ink-950 px-5 py-2.5 text-xs font-semibold text-gold-300 hover:bg-ink-800"
              >
                <FileSpreadsheet className="h-4 w-4" /> Download CA Sales Register (CSV)
              </button>
            </div>

            {snapshot.tallyExports.length > 0 && (
              <div className="mt-4 border-t hairline pt-3 text-xs text-sand-300">
                <p className="font-semibold text-sand-200">Recent Exports:</p>
                <ul className="mt-1 space-y-1">
                  {snapshot.tallyExports.slice(0, 3).map((ex) => (
                    <li key={ex.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        <Download className="mr-1 inline h-3 w-3 text-gold-400" />
                        {ex.fileName} ({ex.billCount} vouchers · ₹{ex.totalAmount.toFixed(2)})
                      </span>
                      <span>{new Date(ex.createdAt).toLocaleTimeString()}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Settled GST Invoices Table */}
        <section className="rounded-2xl border hairline bg-ink-900 p-6">
          <h2 className="font-display text-xl text-sand-50">
            Settled GST Invoices ({snapshot.bills.length})
          </h2>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b hairline text-[11px] uppercase tracking-wider text-sand-300">
                <tr>
                  <th className="py-2.5 pr-4">Invoice #</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Guest / Table</th>
                  <th className="py-2.5 pr-4">Taxable</th>
                  <th className="py-2.5 pr-4">CGST + SGST</th>
                  <th className="py-2.5 pr-4">Total</th>
                  <th className="py-2.5 pr-4">Mode</th>
                  <th className="py-2.5 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d5c8b4]/45">
                {snapshot.bills.map((b) => (
                  <tr key={b.id} className="hover:bg-ink-950/60">
                    <td className="py-3 pr-4 font-mono font-semibold text-sand-50">
                      {b.invoiceNumber}
                    </td>
                    <td className="py-3 pr-4 capitalize text-sand-200">
                      {b.billType.replace("_", " ")}
                    </td>
                    <td className="py-3 pr-4 text-sand-100">
                      {b.customerName}{" "}
                      <span className="text-sand-300">
                        ({b.roomNumber ? `Room ${b.roomNumber}` : b.tableCode})
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-sand-200">₹{b.subtotal.toFixed(2)}</td>
                    <td className="py-3 pr-4 text-sand-200">₹{b.tax.toFixed(2)}</td>
                    <td className="py-3 pr-4 font-semibold text-sand-50">
                      ₹{b.total.toFixed(2)}
                    </td>
                    <td className="py-3 pr-4 uppercase text-gold-300">{b.paymentMode}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedBillId(b.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-gold-500/45 px-3 py-1 font-semibold text-gold-300 hover:bg-gold-500/10"
                      >
                        <Printer className="h-3 w-3" /> View / Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Printable A4 / Thermal Tax Invoice Modal — premium espresso veil +
          floating panel on screen; flat white sheet when printing (print:
          variants deliberately override every veil/panel effect) */}
      {focusedOrSelectedBill && (
        <div
          className="fixed inset-0 z-50 flex animate-[modal-veil-in_220ms_ease-out_both] items-center justify-center bg-ink-900 p-4 print:static print:block print:animate-none print:bg-white print:p-0"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedBillId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Invoice ${focusedOrSelectedBill.invoiceNumber}`}
            className="max-h-[92vh] w-full max-w-2xl animate-[modal-panel-in_320ms_cubic-bezier(0.22,1,0.36,1)_both] overflow-y-auto rounded-3xl border hairline bg-white p-8 text-[#1b1612] shadow-[var(--shadow-lifted)] print:max-h-none print:animate-none print:rounded-none print:border-0 print:shadow-none"
          >
            <div className="flex items-start justify-between border-b border-stone-300 pb-5">
              <div>
                <p className="font-display text-2xl font-bold tracking-wide text-[#1b1612]">
                  {HOTEL.name}
                </p>
                <p className="mt-1 text-xs text-stone-600">{HOTEL.address.full}</p>
                <p className="text-xs text-stone-600">
                  Phone: {HOTEL.phoneDisplay} · Email: {HOTEL.email}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded bg-stone-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-stone-800">
                  GST Tax Invoice
                </span>
                <p className="mt-2 font-mono text-sm font-bold">
                  {focusedOrSelectedBill.invoiceNumber}
                </p>
                <p className="text-xs text-stone-600">
                  Date: {new Date(focusedOrSelectedBill.createdAt).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold uppercase tracking-wider text-stone-500">
                  Billed To
                </p>
                <p className="mt-0.5 text-sm font-bold">
                  {focusedOrSelectedBill.customerName}
                </p>
                {focusedOrSelectedBill.customerPhone && (
                  <p className="text-stone-600">{focusedOrSelectedBill.customerPhone}</p>
                )}
              </div>
              <div className="text-right">
                <p className="font-semibold uppercase tracking-wider text-stone-500">
                  Folio Reference
                </p>
                <p className="mt-0.5 text-sm font-semibold">
                  {focusedOrSelectedBill.roomNumber
                    ? `Room ${focusedOrSelectedBill.roomNumber}`
                    : `Table ${focusedOrSelectedBill.tableCode}`}
                </p>
                <p className="uppercase text-stone-600">
                  Paid via {focusedOrSelectedBill.paymentMode}
                </p>
              </div>
            </div>

            <table className="mt-6 w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-stone-300 text-left uppercase text-stone-600">
                  <th className="py-2">Description</th>
                  <th className="py-2">SAC</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Rate</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {focusedOrSelectedBill.lines.map((ln, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 font-medium">{ln.description}</td>
                    <td className="py-2.5 font-mono text-stone-500">{ln.hsnSac}</td>
                    <td className="py-2.5 text-right">{ln.qty}</td>
                    <td className="py-2.5 text-right">₹{ln.unitPrice.toFixed(2)}</td>
                    <td className="py-2.5 text-right font-semibold">
                      ₹{ln.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-5 ml-auto max-w-xs space-y-1.5 border-t border-stone-300 pt-3 text-xs">
              <div className="flex justify-between">
                <span>Taxable Subtotal</span>
                <span>₹{focusedOrSelectedBill.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>CGST</span>
                <span>₹{focusedOrSelectedBill.cgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>SGST</span>
                <span>₹{focusedOrSelectedBill.sgst.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-stone-300 pt-1.5 text-sm font-bold">
                <span>Invoice Total</span>
                <span>₹{focusedOrSelectedBill.total.toFixed(2)}</span>
              </div>
              {focusedOrSelectedBill.advanceDeducted > 0 && (
                <>
                  <div className="flex justify-between text-stone-600">
                    <span>Less: Advance Paid</span>
                    <span>- ₹{focusedOrSelectedBill.advanceDeducted.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Net Collected</span>
                    <span>₹{focusedOrSelectedBill.netPayable.toFixed(2)}</span>
                  </div>
                </>
              )}
            </div>

            <p className="mt-6 border-t border-stone-200 pt-4 text-center text-[11px] text-stone-500">
              Thank you for staying &amp; dining with {HOTEL.name}, Achrol, Jaipur.
            </p>

            <div className="mt-6 flex justify-end gap-3 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full bg-[#a67b2c] px-5 py-2.5 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" /> Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setSelectedBillId(null)}
                className="rounded-full border border-stone-300 px-5 py-2.5 text-xs font-semibold text-stone-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalBillingPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
          Loading Billing…
        </div>
      }
    >
      <BillingInner />
    </Suspense>
  );
}
