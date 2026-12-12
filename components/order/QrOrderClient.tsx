"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Minus,
  Phone,
  Plus,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Timer,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { formatPrepMs, usePrepElapsedMs } from "@/components/shared/prep-timer";
import type {
  MenuCategoryName,
  MenuItemRecord,
  OrderRecord,
  OrderTimerState,
  TableRecord,
} from "@/lib/pms-types";

const CATEGORIES: ("All" | MenuCategoryName)[] = [
  "All",
  "Starters",
  "Main Course",
  "Breads & Rice",
  "Tandoor & Chinese",
  "Beverages & Desserts",
];

const STATUS_META: Record<
  OrderRecord["status"],
  { label: string; detail: string; step: number; badgeClass: string }
> = {
  pending: {
    label: "Order Received",
    detail: "Your order was placed successfully and has reached the front desk.",
    step: 1,
    badgeClass: "bg-gold-500/15 text-gold-300 border-gold-500/40",
  },
  approved: {
    label: "Order Received",
    detail: "Confirmed by reception — your order is queued for the kitchen.",
    step: 1,
    badgeClass: "bg-gold-500/15 text-gold-300 border-gold-500/40",
  },
  preparing: {
    label: "Preparing",
    detail: "Kitchen staff has started preparing your order — fresh to order.",
    step: 2,
    badgeClass: "bg-terracotta-500/15 text-terracotta-500 border-terracotta-500/40",
  },
  ready: {
    label: "Ready",
    detail: "Kitchen staff has completed your order — it is ready to serve.",
    step: 3,
    badgeClass: "bg-status-available/15 text-status-available border-status-available/40",
  },
  served: {
    label: "Ready",
    detail: "Served at your table / room — enjoy your meal! Order another round anytime.",
    step: 3,
    badgeClass: "bg-status-available/15 text-status-available border-status-available/40",
  },
  rejected: {
    label: "Order Declined",
    detail: "Please contact reception or place an updated selection.",
    step: 0,
    badgeClass: "bg-status-cleaning/15 text-status-cleaning border-status-cleaning/40",
  },
  cancelled: {
    label: "Cancelled",
    detail: "This order was cancelled.",
    step: 0,
    badgeClass: "bg-ink-800 text-sand-300 border-ink-700",
  },
  billed: {
    label: "Completed & Billed",
    detail: "Thank you for dining at Rukmani Restro & Hotel!",
    step: 3,
    badgeClass: "bg-ink-800 text-sand-200 border-ink-700",
  },
};

/**
 * Live preparation timer on the customer tracker card. Uses the shared
 * in-memory server timer anchor (identical to the Kitchen Display value).
 */
function OrderPrepTimer({
  timer,
  serverOffsetMs,
}: {
  timer: OrderTimerState | undefined;
  serverOffsetMs: number;
}) {
  const elapsedMs = usePrepElapsedMs(timer, serverOffsetMs);
  if (!timer || elapsedMs === null) return null;
  const final = timer.durationMs !== null;

  return (
    <div
      className={`mt-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
        final
          ? "border-status-available/40 bg-status-available/10"
          : "border-terracotta-500/40 bg-terracotta-500/10"
      }`}
    >
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
          final ? "text-status-available" : "text-terracotta-500"
        }`}
      >
        <Timer className="h-3.5 w-3.5" />
        {final ? "Ready — total preparation time" : "Live preparation time"}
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

export default function QrOrderClient({
  initialTable,
  initialMenuItems,
  initialActiveOrders,
}: {
  initialTable: TableRecord;
  initialMenuItems: MenuItemRecord[];
  initialActiveOrders: OrderRecord[];
}) {
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>(initialMenuItems);
  const [activeOrders, setActiveOrders] = useState<OrderRecord[]>(initialActiveOrders);
  const [orderTimers, setOrderTimers] = useState<Record<string, OrderTimerState>>({});
  const [selectedCategory, setSelectedCategory] = useState<"All" | MenuCategoryName>("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Per-cart idempotency key — generated lazily on first submit (render must
  // stay pure), regenerated after each successful order.
  const clientTokenRef = useRef<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSubmittedOrder, setJustSubmittedOrder] = useState<string | null>(null);

  // Server clock offset so the customer timer shows the SAME value as the KDS.
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const refreshLiveStatus = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/orders?tableCode=${encodeURIComponent(initialTable.code)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.serverTime === "number") {
        setServerOffsetMs(data.serverTime - Date.now());
      }
      if (data.orderTimers) setOrderTimers(data.orderTimers);
      if (Array.isArray(data.menuItems)) setMenuItems(data.menuItems);
      if (Array.isArray(data.activeOrders)) setActiveOrders(data.activeOrders);
    } catch {
      // ignore transient network poll errors
    }
  }, [initialTable.code]);

  // Baseline poll (keeps menu fresh + covers any SSE hiccup)
  useEffect(() => {
    const timer = setInterval(() => {
      void refreshLiveStatus();
    }, 4000);
    return () => clearInterval(timer);
  }, [refreshLiveStatus]);

  // Real-time channel: status + shared prep-timer updates pushed every second.
  // The customer sees "Preparing" and the live timer the moment the kitchen
  // taps Start — no refresh needed (EventSource auto-reconnects on drops).
  useEffect(() => {
    const src = new EventSource(
      `/api/orders/track?tableCode=${encodeURIComponent(initialTable.code)}`
    );
    src.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as {
          serverTime: number;
          orders: { id: string; status: OrderRecord["status"] }[];
          orderTimers: Record<string, OrderTimerState>;
        };
        setServerOffsetMs(data.serverTime - Date.now());
        setOrderTimers(data.orderTimers || {});
        setActiveOrders((prev) => {
          const known = new Set(prev.map((o) => o.id));
          if (data.orders.some((x) => !known.has(x.id))) {
            // A brand-new order appeared — fetch its full record via REST.
            setTimeout(() => void refreshLiveStatus(), 0);
          }
          let changed = false;
          const next: OrderRecord[] = [];
          for (const o of prev) {
            const hit = data.orders.find((x) => x.id === o.id);
            if (!hit) {
              changed = true; // no longer active (billed / aged out)
              continue;
            }
            if (hit.status !== o.status) {
              changed = true;
              next.push({ ...o, status: hit.status });
            } else {
              next.push(o);
            }
          }
          return changed ? next : prev;
        });
      } catch {
        // malformed frame — ignore; next tick resyncs
      }
    };
    return () => src.close();
  }, [initialTable.code, refreshLiveStatus]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menuItems, selectedCategory, search]);

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([itemId, qty]) => {
        const item = menuItems.find((m) => m.id === itemId);
        return item ? { item, qty } : null;
      })
      .filter((x): x is { item: MenuItemRecord; qty: number } => Boolean(x));
  }, [cart, menuItems]);

  const totalItems = useMemo(
    () => cartEntries.reduce((s, e) => s + e.qty, 0),
    [cartEntries]
  );
  const cartSubtotal = useMemo(
    () => cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0),
    [cartEntries]
  );

  function adjustQty(itemId: string, delta: number) {
    setCart((prev) => {
      const nextQty = Math.max(0, (prev[itemId] || 0) + delta);
      const copy = { ...prev };
      if (nextQty === 0) {
        delete copy[itemId];
      } else {
        copy[itemId] = nextQty;
      }
      return copy;
    });
  }

  async function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cartEntries.length) return;
    setSubmitting(true);
    setErrorMsg(null);
    if (!clientTokenRef.current) {
      clientTokenRef.current =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `ct-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    }

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableCode: initialTable.code,
          customerName: customerName.trim() || undefined,
          customerNote: customerNote.trim() || undefined,
          // Idempotency key: survives double-taps/retries — the server returns
          // the original order instead of placing it twice.
          clientToken: clientTokenRef.current,
          items: cartEntries.map((c) => ({
            itemId: c.item.id,
            qty: c.qty,
          })),
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || "Could not submit order.");
        setSubmitting(false);
        return;
      }

      setCart({});
      setCustomerNote("");
      setDrawerOpen(false);
      setJustSubmittedOrder(body.order?.orderNumber || "Order");
      // New token for the NEXT distinct order (the placed one is done).
      clientTokenRef.current = crypto.randomUUID();
      setSubmitting(false);
      await refreshLiveStatus();
    } catch {
      setErrorMsg("Network error submitting order. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 pb-28">
      {/* Top Hospitality Header */}
      <header className="sticky top-0 z-30 border-b hairline bg-ink-950/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold tracking-[0.22em] text-gold-400">
                RUKMANI RESTRO
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-status-available/40 bg-status-available/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-status-available">
                <span className="h-1.5 w-1.5 rounded-full bg-status-available" /> Pure Veg
              </span>
            </div>
            <p className="mt-0.5 font-display text-lg text-sand-50">
              {initialTable.type === "room"
                ? `24×7 In-Room Dining · ${initialTable.label}`
                : `Dine-In QR Menu · ${initialTable.label}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-gold-500/40 bg-ink-900 px-3 py-1.5 text-xs font-semibold text-gold-300">
              <QrCode className="h-3.5 w-3.5" aria-hidden />
              {initialTable.code}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6">
        {/* Confirmation Toast */}
        {justSubmittedOrder && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-status-available/40 bg-status-available/10 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-status-available" />
              <div>
                <p className="text-sm font-semibold text-sand-50">
                  {justSubmittedOrder} sent to Reception!
                </p>
                <p className="mt-0.5 text-xs text-sand-200">
                  Live status updates automatically every few seconds below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setJustSubmittedOrder(null)}
              className="text-sand-300 hover:text-sand-50"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Live Order Tracker */}
        {activeOrders.length > 0 && (
          <section className="mb-7 space-y-3" aria-label="Live order tracker">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-400">
                Live Order Status ({activeOrders.length})
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-sand-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-status-available" />
                Live · real-time
              </span>
            </div>

            {activeOrders.map((ord) => {
              const meta = STATUS_META[ord.status];
              return (
                <div
                  key={ord.id}
                  className="rounded-2xl border hairline bg-ink-900 p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-base font-semibold text-sand-50">
                        {ord.orderNumber}
                      </span>
                      <span className="ml-2 text-xs text-sand-300">
                        · {new Date(ord.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs text-sand-200">{meta.detail}</p>

                  {meta.step > 0 && (
                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      {["Order Received", "Preparing", "Ready"].map((lbl, idx) => {
                        const active = meta.step >= idx + 1;
                        return (
                          <div key={lbl}>
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                active ? "bg-gold-500" : "bg-ink-700"
                              }`}
                            />
                            <p
                              className={`mt-1 text-[10px] font-medium ${
                                active ? "text-sand-100" : "text-sand-300/70"
                              }`}
                            >
                              {lbl}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(ord.status === "preparing" ||
                    ord.status === "ready" ||
                    ord.status === "served") && (
                    <OrderPrepTimer
                      timer={orderTimers[ord.id]}
                      serverOffsetMs={serverOffsetMs}
                    />
                  )}

                  <ul className="mt-3 border-t hairline pt-2.5 text-xs text-sand-200 space-y-1">
                    {ord.items.map((it) => (
                      <li key={it.id} className="flex justify-between">
                        <span>
                          {it.qty} × {it.itemName}
                        </span>
                        <span className="font-medium text-sand-100">
                          ₹{it.qty * it.unitPrice}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}

        {/* Search & Category Filter */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-300" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search paneer, naan, dal, noodles, tea…"
              className="w-full rounded-xl border hairline bg-ink-900 py-2.5 pl-10 pr-4 text-sm text-sand-50 placeholder:text-sand-300 focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-gold-500 text-[#faf7f2]"
                      : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dish Cards */}
        <div className="mt-5 space-y-3">
          {filteredMenu.map((dish) => {
            const qty = cart[dish.id] || 0;
            return (
              <div
                key={dish.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border hairline bg-ink-900 p-4 transition ${
                  !dish.isAvailable ? "opacity-55" : ""
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded border border-status-available"
                      title="Pure Vegetarian"
                    >
                      <span className="h-2 w-2 rounded-full bg-status-available" />
                    </span>
                    {dish.popular && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gold-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-300">
                        <Sparkles className="h-2.5 w-2.5" /> Chef’s Pick
                      </span>
                    )}
                    <span className="text-[11px] text-sand-300">{dish.category}</span>
                  </div>

                  <h3 className="mt-1 font-display text-lg text-sand-50">{dish.name}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-sand-200">
                    {dish.description}
                  </p>
                  <p className="mt-2 font-display text-base font-semibold text-sand-50">
                    ₹{dish.price}
                  </p>
                </div>

                <div className="flex flex-col items-end justify-center pt-1">
                  {!dish.isAvailable ? (
                    <span className="rounded-lg border hairline bg-ink-800 px-3 py-1.5 text-xs font-medium text-sand-300">
                      Sold Out
                    </span>
                  ) : qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => adjustQty(dish.id, 1)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gold-500 bg-ink-950 px-4 py-2 text-xs font-semibold text-gold-300 shadow-xs transition hover:bg-gold-500 hover:text-[#faf7f2]"
                    >
                      <Plus className="h-3.5 w-3.5" /> ADD
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl bg-gold-500 px-2.5 py-1.5 text-[#faf7f2]">
                      <button
                        type="button"
                        onClick={() => adjustQty(dish.id, -1)}
                        className="rounded p-0.5 hover:bg-black/15"
                        aria-label={`Decrease ${dish.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-4 text-center text-xs font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => adjustQty(dish.id, 1)}
                        className="rounded p-0.5 hover:bg-black/15"
                        aria-label={`Increase ${dish.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Helpful Assistance Note */}
        <div className="mt-8 rounded-2xl border hairline bg-ink-900/60 p-4 text-xs text-sand-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-gold-400" />
              Freshly cooked to order · Need assistance at {initialTable.label}?
            </span>
            <a
              href="tel:+919509549729"
              className="inline-flex items-center gap-1 font-semibold text-gold-300 underline"
            >
              <Phone className="h-3.5 w-3.5" /> Call Front Desk
            </a>
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11px] text-sand-300">
            <Link href="/" className="underline hover:text-sand-100">
              Main Hotel Website
            </Link>
            <span>·</span>
            <Link href="/portal/reception" className="underline hover:text-sand-100">
              Staff Reception View
            </Link>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t hairline bg-ink-950/95 p-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
            <div>
              <p className="text-xs text-sand-300">
                {totalItems} {totalItems === 1 ? "item" : "items"} · {initialTable.label}
              </p>
              <p className="font-display text-xl font-semibold text-sand-50">
                ₹{cartSubtotal}{" "}
                <span className="font-sans text-[11px] font-normal text-sand-300">
                  + 5% GST on bill
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-6 py-3 text-sm font-semibold text-[#faf7f2] shadow-md transition hover:bg-gold-600"
            >
              <ShoppingBag className="h-4 w-4" />
              Review &amp; Place Order
            </button>
          </div>
        </div>
      )}

      {/* Slide-up Checkout Sheet */}
      {drawerOpen && (
        <div className="modal-veil fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
          <div className="modal-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-gold-500/25 bg-ink-950 p-6 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-400">
                  Confirm QR Order · {initialTable.label}
                </p>
                <h2 className="mt-0.5 font-display text-2xl text-sand-50">Your Tray</h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full border hairline bg-ink-900 p-2 text-sand-200 hover:bg-ink-800"
                aria-label="Close tray"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="mt-4 divide-y divide-[#d5c8b4]/60 border-y hairline">
              {cartEntries.map(({ item, qty }) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-sand-50">{item.name}</p>
                    <p className="text-xs text-sand-300">₹{item.price} each</p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-lg border hairline bg-ink-900 px-2 py-1">
                    <button
                      type="button"
                      onClick={() => adjustQty(item.id, -1)}
                      className="text-sand-200 hover:text-sand-50"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-4 text-center text-xs font-semibold text-sand-50">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustQty(item.id, 1)}
                      className="text-sand-200 hover:text-sand-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="w-16 text-right text-sm font-semibold text-sand-50">
                    ₹{item.price * qty}
                  </p>
                </li>
              ))}
            </ul>

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Your Name (optional)
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="mt-1 w-full rounded-xl border hairline bg-ink-900 px-3.5 py-2 text-sm text-sand-50 placeholder:text-sand-300 focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sand-200">
                  Cooking Instructions / Spice Level (optional)
                </label>
                <input
                  type="text"
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="e.g. Less spicy, no onion, extra butter on roti…"
                  className="mt-1 w-full rounded-xl border hairline bg-ink-900 px-3.5 py-2 text-sm text-sand-50 placeholder:text-sand-300 focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl bg-ink-900 p-3 text-xs text-sand-200">
                <div className="flex justify-between">
                  <span>Items Subtotal</span>
                  <span className="font-semibold text-sand-50">₹{cartSubtotal}</span>
                </div>
                <div className="mt-1 flex justify-between text-sand-300">
                  <span>GST (5% — settled on final bill)</span>
                  <span>₹{(cartSubtotal * 0.05).toFixed(2)}</span>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-sand-300">
                  <Clock className="h-3.5 w-3.5 text-gold-400" />
                  {initialTable.type === "room"
                    ? "Pay now at delivery or add to your Room Folio at checkout."
                    : "No online payment needed now — settle by Cash, UPI, or Card after your meal."}
                </p>
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-status-cleaning/40 bg-status-cleaning/10 px-3 py-2 text-xs text-status-cleaning">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || cartEntries.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gold-500 px-6 py-3.5 text-sm font-semibold text-[#faf7f2] transition hover:bg-gold-600 disabled:opacity-50"
              >
                <UtensilsCrossed className="h-4 w-4" />
                {submitting
                  ? "Sending Order to Reception…"
                  : `Place Order for ${initialTable.label} · ₹${cartSubtotal}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
