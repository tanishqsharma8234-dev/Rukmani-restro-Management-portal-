"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChefHat,
  Minus,
  Plus,
  Receipt,
  UtensilsCrossed,
  X,
  XCircle,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import type { BillPaymentMode, BillRecord, OrderRecord } from "@/lib/pms-types";

export default function PortalReceptionOrdersPage() {
  const { snapshot, loading, error, actionBusy, runAction } = usePortalState(4000);
  const [posTableCode, setPosTableCode] = useState("T1");
  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posNote, setPosNote] = useState("");
  const [posCustomer, setPosCustomer] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [settlingOrder, setSettlingOrder] = useState<OrderRecord | null>(null);
  const [paymentMode, setPaymentMode] = useState<BillPaymentMode>("upi");

  const posEntries = useMemo(() => {
    if (!snapshot) return [];
    return Object.entries(posCart)
      .filter(([, q]) => q > 0)
      .map(([id, qty]) => {
        const item = snapshot.menuItems.find((m) => m.id === id);
        return item ? { item, qty } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [posCart, snapshot]);

  const posSubtotal = useMemo(
    () => posEntries.reduce((s, e) => s + e.item.price * e.qty, 0),
    [posEntries]
  );

  function adjustPosQty(id: string, delta: number) {
    setPosCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  async function handleCreatePosOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!posEntries.length) return;
    setErrMsg(null);

    const res = await runAction<{ order: OrderRecord }>({
      action: "create_pos_order",
      tableCode: posTableCode,
      customerName: posCustomer,
      customerNote: posNote,
      items: posEntries.map((e) => ({ itemId: e.item.id, qty: e.qty })),
    });

    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }

    setPosCart({});
    setPosNote("");
    setPosCustomer("");
    setToast(
      `Created ${res.data.order.orderNumber} (${res.data.order.tableLabel}) and sent straight to Kitchen!`
    );
  }

  async function handleSettleBill(e: React.FormEvent) {
    e.preventDefault();
    if (!settlingOrder) return;
    setErrMsg(null);

    const res = await runAction<{ bill?: BillRecord; postedToRoom?: string }>({
      action: "settle_order_bill",
      orderId: settlingOrder.id,
      paymentMode,
    });

    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }

    if (res.data.postedToRoom) {
      setToast(
        `Posted ${settlingOrder.orderNumber} (₹${settlingOrder.subtotal}) to Room ${res.data.postedToRoom} folio!`
      );
    } else if (res.data.bill) {
      setToast(
        `Settled ${res.data.bill.invoiceNumber} (₹${res.data.bill.total.toFixed(2)} via ${paymentMode.toUpperCase()}).`
      );
    }
    setSettlingOrder(null);
  }

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading Reception Order Queue &amp; POS…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load reception orders."}
      </div>
    );
  }

  const pendingOrders = snapshot.orders.filter((o) => o.status === "pending");
  const activeOrders = snapshot.orders.filter((o) =>
    ["approved", "preparing", "ready", "served"].includes(o.status)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
            QR Approval Gate + Counter POS
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            Reception Orders &amp; Restaurant POS
          </h1>
          <p className="mt-1 text-sm text-sand-200">
            Verify incoming customer QR orders before they hit the kitchen, track active
            tables &amp; rooms, or punch direct counter orders.
          </p>
        </div>
        <Link
          href="/portal/kitchen"
          className="inline-flex items-center gap-2 rounded-full border border-gold-500/45 px-4 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10"
        >
          <ChefHat className="h-4 w-4" /> Open Kitchen Display (KDS)
        </Link>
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
        {/* Left 7 cols: Live Order Queues */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Pending QR Orders */}
          <section className="rounded-2xl border border-gold-500/45 bg-ink-900 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl text-sand-50">
                1. Incoming Customer QR Orders ({pendingOrders.length})
              </h2>
              <Link
                href="/order/T3"
                target="_blank"
                className="text-xs font-semibold text-gold-300 underline"
              >
                Simulate Guest QR (T3) ↗
              </Link>
            </div>

            {pendingOrders.length === 0 ? (
              <p className="mt-3 text-xs text-sand-300">
                No unapproved QR orders right now. New scans appear here automatically within
                4 seconds.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border hairline bg-ink-950 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="rounded-lg bg-terracotta-500 px-2.5 py-1 text-xs font-bold text-[#faf7f2]">
                          {ord.tableLabel}
                        </span>
                        <span className="ml-2 font-display text-base font-semibold text-sand-50">
                          {ord.orderNumber}
                        </span>
                        {ord.customerName && (
                          <span className="ml-2 text-xs text-sand-200">
                            · {ord.customerName}
                          </span>
                        )}
                      </div>
                      <span className="font-display text-base font-bold text-sand-50">
                        ₹{ord.subtotal}
                      </span>
                    </div>

                    <ul className="text-xs text-sand-100 space-y-1">
                      {ord.items.map((it) => (
                        <li key={it.id}>
                          <strong>{it.qty}×</strong> {it.itemName} (₹{it.qty * it.unitPrice})
                        </li>
                      ))}
                    </ul>

                    {ord.customerNote && (
                      <p className="rounded-lg bg-ink-900 px-3 py-1.5 text-xs italic text-gold-300">
                        Guest Note: “{ord.customerNote}”
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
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
                        className="inline-flex items-center gap-1.5 rounded-full bg-status-available px-4 py-2 text-xs font-semibold text-[#faf7f2] hover:opacity-95 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Forward to
                        Kitchen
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
                        className="inline-flex items-center gap-1.5 rounded-full border border-status-cleaning/40 px-4 py-2 text-xs font-semibold text-status-cleaning hover:bg-status-cleaning/10 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Active Kitchen / Running Tables & Room Service */}
          <section className="rounded-2xl border hairline bg-ink-900 p-5">
            <h2 className="font-display text-xl text-sand-50">
              2. Running Orders — Kitchen, Served &amp; Ready to Bill ({activeOrders.length})
            </h2>

            {activeOrders.length === 0 ? (
              <p className="mt-3 text-xs text-sand-300">No active running orders.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {activeOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="rounded-2xl border hairline bg-ink-950 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-bold text-sand-50">
                          {ord.tableLabel}
                        </span>
                        <span className="text-xs text-sand-300">{ord.orderNumber}</span>
                        <span className="rounded-full bg-ink-800 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-gold-300">
                          {ord.status}
                        </span>
                      </div>
                      <span className="font-display text-base font-bold text-sand-50">
                        ₹{ord.subtotal}
                      </span>
                    </div>

                    <p className="text-xs text-sand-200">
                      {ord.items.map((i) => `${i.qty}× ${i.itemName}`).join(" · ")}
                    </p>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {ord.status === "ready" && (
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
                          className="rounded-full bg-status-occupied px-4 py-1.5 text-xs font-semibold text-[#faf7f2]"
                        >
                          Mark Served
                        </button>
                      )}

                      {["ready", "served", "approved", "preparing"].includes(ord.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettlingOrder(ord);
                            setPaymentMode(
                              ord.tableType === "room" ? "room_charge" : "upi"
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-gold-500 px-4 py-1.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          {ord.tableType === "room"
                            ? "Post to Room / Settle Bill"
                            : "Generate GST Bill"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 5 cols: Counter / Waiter POS Order Pad */}
        <section className="lg:col-span-5">
          <div className="rounded-2xl border hairline bg-ink-900 p-5">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-5 w-5 text-gold-400" />
              <h2 className="font-display text-xl text-sand-50">
                Direct Counter / Waiter POS
              </h2>
            </div>
            <p className="mt-1 text-xs text-sand-200">
              Punch walk-in or phone room-service orders directly to Kitchen (skipping QR
              approval).
            </p>

            <form onSubmit={handleCreatePosOrder} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Table or Room
                  </label>
                  <select
                    value={posTableCode}
                    onChange={(e) => setPosTableCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  >
                    {snapshot.tables.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label} ({t.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Guest Name (opt.)
                  </label>
                  <input
                    type="text"
                    value={posCustomer}
                    onChange={(e) => setPosCustomer(e.target.value)}
                    placeholder="Walk-in"
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50"
                  />
                </div>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto rounded-xl border hairline bg-ink-950 p-2.5">
                {snapshot.menuItems
                  .filter((m) => m.isAvailable)
                  .map((dish) => {
                    const qty = posCart[dish.id] || 0;
                    return (
                      <div
                        key={dish.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-ink-900 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-sand-50">{dish.name}</p>
                          <p className="text-[11px] text-sand-300">₹{dish.price}</p>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          {qty > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => adjustPosQty(dish.id, -1)}
                                className="rounded border hairline bg-ink-950 p-1 text-sand-200"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-4 text-center font-bold text-sand-50">
                                {qty}
                              </span>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => adjustPosQty(dish.id, 1)}
                            className="rounded bg-gold-500 p-1 text-[#faf7f2]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <input
                type="text"
                value={posNote}
                onChange={(e) => setPosNote(e.target.value)}
                placeholder="Kitchen note (e.g. Jain / less oil / extra crispy)"
                className="w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-xs text-sand-50"
              />

              <button
                type="submit"
                disabled={actionBusy || posEntries.length === 0}
                className="w-full rounded-full bg-gold-500 px-5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
              >
                {posEntries.length === 0
                  ? "Tap + on Dishes Above"
                  : `Send Ticket to Kitchen · ₹${posSubtotal}`}
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Settle Order Modal */}
      {settlingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-3xl border hairline bg-ink-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-sand-50">
                Settle {settlingOrder.orderNumber} ({settlingOrder.tableLabel})
              </h2>
              <button
                type="button"
                onClick={() => setSettlingOrder(null)}
                className="rounded-full border hairline bg-ink-900 p-2 text-sand-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl bg-ink-900 p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span>Food Subtotal</span>
                <span className="font-semibold text-sand-50">₹{settlingOrder.subtotal}</span>
              </div>
              <div className="flex justify-between text-sand-300">
                <span>CGST (2.5%) + SGST (2.5%)</span>
                <span>₹{(settlingOrder.subtotal * 0.05).toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t hairline pt-1.5 text-sm font-bold text-sand-50">
                <span>Grand Total</span>
                <span>₹{(settlingOrder.subtotal * 1.05).toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleSettleBill} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Payment Method
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as BillPaymentMode)}
                  className="mt-1 w-full rounded-xl border hairline bg-ink-900 px-3 py-2.5 text-sm text-sand-50"
                >
                  {settlingOrder.tableType === "room" && (
                    <option value="room_charge">
                      Post to Active Room Folio (Settle at Check-Out)
                    </option>
                  )}
                  <option value="upi">UPI (QR / GPay / PhonePe)</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={actionBusy}
                className="w-full rounded-full bg-gold-500 px-5 py-3 text-sm font-semibold text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
              >
                {paymentMode === "room_charge"
                  ? `Post ₹${settlingOrder.subtotal} to ${settlingOrder.tableLabel} Folio`
                  : `Confirm Paid & Generate GST Invoice`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
