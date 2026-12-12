"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  IndianRupee,
  MessageSquareHeart,
  Pencil,
  Plus,
  ShieldAlert,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";
import type { MenuCategoryName, RoomCategorySlug } from "@/lib/pms-types";

const MENU_CATS: MenuCategoryName[] = [
  "Starters",
  "Main Course",
  "Breads & Rice",
  "Tandoor & Chinese",
  "Beverages & Desserts",
];

const FLOOR_LABELS: Record<number, string> = {
  1: "First Floor",
  2: "Second Floor",
  3: "Third Floor",
};

/** Owner-configurable room categories (labels kept short for the selector). */
const CATEGORY_OPTIONS: { slug: RoomCategorySlug; label: string }[] = [
  { slug: "executive-ac", label: "AC" },
  { slug: "deluxe-non-ac", label: "Non-AC" },
  { slug: "monthly-pg", label: "Monthly PG" },
];

const CATEGORY_BADGE: Record<string, string> = {
  "executive-ac": "bg-gold-500/15 text-gold-300",
  "deluxe-non-ac": "bg-ink-800 text-sand-200",
  "monthly-pg": "border border-gold-500/50 text-gold-300",
};

export default function PortalSettingsAndInboxPage() {
  const { snapshot, loading, error, actionBusy, runAction } = usePortalState(6000);
  const [activeTab, setActiveTab] = useState<"menu" | "tariffs" | "rooms" | "feedback" | "audit">(
    "menu"
  );
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Room Configuration edit-modal state (owner-only edits)
  const [editingRoomNum, setEditingRoomNum] = useState<string | null>(null);
  const [targetCategory, setTargetCategory] = useState<RoomCategorySlug>("executive-ac");
  const [residentName, setResidentName] = useState("");
  const [pgOccupied, setPgOccupied] = useState(false);
  const [confirmArmed, setConfirmArmed] = useState(false);

  // Add new dish state
  const [dishName, setDishName] = useState("");
  const [dishCategory, setDishCategory] = useState<MenuCategoryName>("Main Course");
  const [dishPrice, setDishPrice] = useState(190);
  const [dishDesc, setDishDesc] = useState("");

  // Tariff inputs
  const [tariffEdit, setTariffEdit] = useState<Record<string, number>>({});

  function openRoomEditor(roomNumber: string, currentSlug: RoomCategorySlug) {
    setEditingRoomNum(roomNumber);
    setTargetCategory(currentSlug);
    const current = snapshot?.roomBoard.find((r) => r.room.number === roomNumber);
    setResidentName(current?.room.residentName ?? "");
    setPgOccupied(Boolean(current?.room.pgOccupied));
    setConfirmArmed(false);
    setErrMsg(null);
  }

  async function handleSaveRoomCategory() {
    if (!editingRoomNum || !snapshot) return;
    const item = snapshot.roomBoard.find((r) => r.room.number === editingRoomNum);
    if (!item) return;
    // Occupied / reserved rooms require an explicit second confirmation.
    const needsConfirm =
      item.derivedStatus === "occupied" || item.derivedStatus === "reserved";
    if (needsConfirm && !confirmArmed) {
      setConfirmArmed(true);
      return;
    }
    const res = await runAction({
      action: "change_room_category",
      roomNumber: editingRoomNum,
      categorySlug: targetCategory,
      ...(targetCategory === "monthly-pg" ? { residentName, pgOccupied } : {}),
    });
    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    const newName =
      snapshot.categories.find((c) => c.slug === targetCategory)?.name ?? targetCategory;
    const residentNote =
      targetCategory === "monthly-pg"
        ? ` — ${pgOccupied ? "occupied" : "vacant"}${residentName.trim() ? ` by ${residentName.trim()}` : ""}`
        : "";
    setToast(`Room ${editingRoomNum} category updated to ${newName}${residentNote}.`);
    setEditingRoomNum(null);
    setConfirmArmed(false);
  }

  async function handleAddDish(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    const res = await runAction({
      action: "upsert_menu_item",
      category: dishCategory,
      name: dishName,
      description: dishDesc || "Freshly prepared at Rukmani Restro.",
      price: dishPrice,
      isVeg: true,
      isAvailable: true,
      priceChanged: true,
    });
    if (!res.ok) {
      setErrMsg(res.error);
      return;
    }
    setDishName("");
    setDishDesc("");
    setToast(`Added "${dishName}" to live QR & Website Menu!`);
  }

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Loading Settings &amp; Guest Inbox…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load settings."}
      </div>
    );
  }

  const isOwner = snapshot.user.role === "owner";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
          Menu Control · Room Tariffs · Guest Feedback · Audit Trail
        </p>
        <h1 className="mt-1 font-display text-3xl text-sand-50">
          Settings, Menu Manager &amp; Guest Inbox
        </h1>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("menu")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            activeTab === "menu"
              ? "bg-gold-500 text-[#faf7f2]"
              : "border hairline bg-ink-900 text-sand-200"
          }`}
        >
          <UtensilsCrossed className="h-3.5 w-3.5" /> Live Menu ({snapshot.menuItems.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("tariffs")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            activeTab === "tariffs"
              ? "bg-gold-500 text-[#faf7f2]"
              : "border hairline bg-ink-900 text-sand-200"
          }`}
        >
          <IndianRupee className="h-3.5 w-3.5" /> Room Tariffs ({snapshot.categories.length} Categories)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("rooms")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            activeTab === "rooms"
              ? "bg-gold-500 text-[#faf7f2]"
              : "border hairline bg-ink-900 text-sand-200"
          }`}
        >
          <BedDouble className="h-3.5 w-3.5" /> Room Configuration (
          {snapshot.roomBoard.length} Rooms)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("feedback")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            activeTab === "feedback"
              ? "bg-gold-500 text-[#faf7f2]"
              : "border hairline bg-ink-900 text-sand-200"
          }`}
        >
          <MessageSquareHeart className="h-3.5 w-3.5" /> Guest Feedback (
          {snapshot.feedback.length})
        </button>

        {isOwner && (
          <button
            type="button"
            onClick={() => setActiveTab("audit")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
              activeTab === "audit"
                ? "bg-gold-500 text-[#faf7f2]"
                : "border hairline bg-ink-900 text-sand-200"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Security Audit Log (
            {snapshot.auditLogs.length})
          </button>
        )}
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

      {/* TAB 1: LIVE MENU MANAGER */}
      {activeTab === "menu" && (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            {snapshot.menuItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border hairline bg-ink-900 p-4"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-gold-400">
                    {item.category}
                  </span>
                  <h3 className="font-display text-lg text-sand-50">{item.name}</h3>
                  <p className="text-xs text-sand-200">₹{item.price}</p>
                </div>

                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runAction({
                      action: "upsert_menu_item",
                      id: item.id,
                      category: item.category,
                      name: item.name,
                      description: item.description,
                      price: item.price,
                      isVeg: item.isVeg,
                      isAvailable: !item.isAvailable,
                      popular: item.popular,
                      priceChanged: false,
                    })
                  }
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    item.isAvailable
                      ? "bg-status-available/15 text-status-available hover:bg-status-available/25"
                      : "bg-status-cleaning/15 text-status-cleaning hover:bg-status-cleaning/25"
                  }`}
                >
                  {item.isAvailable ? "In Stock (Tap to Pause)" : "Sold Out (Tap to Enable)"}
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border hairline bg-ink-900 p-6">
              <h2 className="font-display text-xl text-sand-50">Add New Dish to QR Menu</h2>
              <p className="mt-1 text-xs text-sand-200">
                {isOwner
                  ? "Appears immediately across /order/T1..T8 and all 18 in-room QR menus."
                  : "Sign in as Owner to add new priced dishes."}
              </p>

              <form onSubmit={handleAddDish} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Dish Name *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isOwner}
                    value={dishName}
                    onChange={(e) => setDishName(e.target.value)}
                    placeholder="e.g. Kadai Paneer"
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50 disabled:opacity-50"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Category
                    </label>
                    <select
                      disabled={!isOwner}
                      value={dishCategory}
                      onChange={(e) => setDishCategory(e.target.value as MenuCategoryName)}
                      className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50 disabled:opacity-50"
                    >
                      {MENU_CATS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sand-200">
                      Price (₹) *
                    </label>
                    <input
                      type="number"
                      min={10}
                      required
                      disabled={!isOwner}
                      value={dishPrice}
                      onChange={(e) => setDishPrice(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50 disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-sand-200">
                    Short Description
                  </label>
                  <input
                    type="text"
                    disabled={!isOwner}
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Prepared fresh with roasted spices"
                    className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50 disabled:opacity-50"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!isOwner || actionBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gold-500 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" /> Publish Dish
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ROOM CATEGORY TARIFFS */}
      {activeTab === "tariffs" && (
        <div className="grid gap-6 md:grid-cols-2">
          {snapshot.categories.map((cat) => {
            const isMonthly = cat.pricePerNight === null;
            const roomCount = snapshot.roomBoard.length
              ? snapshot.roomBoard.filter((r) => r.category.slug === cat.slug).length
              : 0;
            const draftVal = tariffEdit[cat.slug] ?? cat.pricePerNight ?? 0;
            return (
              <div
                key={cat.id}
                className="rounded-2xl border hairline bg-ink-900 p-6 space-y-4"
              >
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-gold-400">
                    {cat.climate} · {roomCount} Room{roomCount === 1 ? "" : "s"}
                  </span>
                  <h2 className="mt-1 font-display text-2xl text-sand-50">{cat.name}</h2>
                  <p className="mt-1 text-xs text-sand-200">
                    {isMonthly ? (
                      <>
                        Nightly Tariff:{" "}
                        <strong className="text-gold-300">
                          Blank — owner-managed monthly rental
                        </strong>{" "}
                        · Max {cat.capacity} guests
                      </>
                    ) : (
                      <>
                        Current Nightly Tariff: <strong>₹{cat.pricePerNight}</strong> · Max{" "}
                        {cat.capacity} guests
                      </>
                    )}
                  </p>
                </div>

                {isMonthly ? (
                  <p className="rounded-xl border border-gold-500/40 bg-gold-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-gold-300">
                    Monthly Room (PG) pricing is intentionally left blank. The owner arranges
                    each monthly rental personally — the system never auto-generates rental
                    amounts, and monthly stays never enter daily revenue, ADR, or tariff
                    calculations.
                  </p>
                ) : null}

                {!isMonthly && (
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-sand-200">
                      Nightly Tariff (₹) {isOwner ? "" : "(Owner Only)"}
                    </label>
                    <input
                      type="number"
                      min={500}
                      disabled={!isOwner}
                      value={draftVal}
                      onChange={(e) =>
                        setTariffEdit((prev) => ({
                          ...prev,
                          [cat.slug]: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-xl border hairline bg-ink-950 px-3 py-2 text-sm text-sand-50 disabled:opacity-50"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!isOwner || actionBusy}
                    onClick={async () => {
                      const res = await runAction({
                        action: "update_tariff",
                        slug: cat.slug,
                        pricePerNight: draftVal,
                      });
                      if (res.ok) {
                        setToast(`Updated ${cat.name} tariff to ₹${draftVal}/night.`);
                      } else {
                        setErrMsg(res.error);
                      }
                    }}
                    className="rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
                  >
                    Save Tariff
                  </button>
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: ROOM CONFIGURATION (owner-editable categories) */}
      {activeTab === "rooms" && (
        <div className="space-y-6">
          <div className="rounded-2xl border hairline bg-ink-900 p-5">
            <h2 className="font-display text-xl text-sand-50">Room Configuration</h2>
            <p className="mt-1 text-xs leading-relaxed text-sand-200">
              {isOwner ? (
                <>
                  Change any room between <strong>AC</strong>, <strong>Non-AC</strong>, and{" "}
                  <strong>Monthly PG</strong>. Updates apply instantly across the Live Status
                  Matrix, Room Board, Check-in, Reservations, and dashboards — no refresh
                  needed. Monthly PG rooms count toward occupancy but never toward daily
                  revenue, ADR, or tariff totals.
                </>
              ) : (
                <>
                  Current category for every room.{" "}
                  <strong>Only the Owner can change room categories.</strong>
                </>
              )}
            </p>
          </div>

          {[1, 2, 3].map((floorNum) => {
            const floorRooms = snapshot.roomBoard.filter(
              (item) => item.room.floor === floorNum
            );
            if (!floorRooms.length) return null;
            return (
              <div key={floorNum}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-400">
                  {FLOOR_LABELS[floorNum] ?? `Floor ${floorNum}`} ·{" "}
                  {floorRooms[0]?.room.number}–{floorRooms[floorRooms.length - 1]?.room.number}
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {floorRooms.map((item) => (
                    <div
                      key={item.room.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border hairline bg-ink-900 p-4"
                    >
                      <div>
                        <p className="font-display text-lg text-sand-50">
                          Room {item.room.number}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            CATEGORY_BADGE[item.category.slug] ?? "bg-ink-800 text-sand-200"
                          }`}
                        >
                          {item.category.slug === "monthly-pg"
                            ? "Monthly PG"
                            : item.category.slug === "executive-ac"
                              ? "AC"
                              : "Non-AC"}
                        </span>
                        {item.category.slug === "monthly-pg" && (
                          <p className="mt-1.5 text-[11px] font-semibold text-sand-200">
                            {item.room.pgOccupied
                              ? `Occupied${item.room.residentName ? ` · ${item.room.residentName}` : ""}`
                              : "Vacant"}
                          </p>
                        )}
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            openRoomEditor(item.room.number, item.category.slug)
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border hairline bg-ink-950 px-3.5 py-1.5 text-xs font-semibold text-sand-200 hover:bg-ink-800 disabled:opacity-50"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: GUEST FEEDBACK INBOX */}
      {activeTab === "feedback" && (
        <div className="space-y-3">
          {snapshot.feedback.length === 0 ? (
            <div className="rounded-2xl border hairline bg-ink-900 p-6 text-xs text-sand-300">
              No guest feedback messages yet.
            </div>
          ) : (
            snapshot.feedback.map((fb) => (
              <div
                key={fb.id}
                className="rounded-2xl border hairline bg-ink-900 p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-semibold text-sand-50">
                      {fb.guestName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-500/15 px-2.5 py-0.5 text-xs font-semibold text-gold-300">
                      <Star className="h-3 w-3 fill-current" /> {fb.rating} / 5
                    </span>
                    <span className="rounded-full border hairline px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sand-300">
                      {fb.status}
                    </span>
                  </div>
                  <span className="text-xs text-sand-300">
                    {new Date(fb.createdAt).toLocaleString()}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-sand-100">“{fb.message}”</p>

                <div className="flex gap-2 pt-1">
                  {fb.status === "new" && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction({
                          action: "update_feedback",
                          id: fb.id,
                          status: "read",
                        })
                      }
                      className="rounded-full border hairline bg-ink-950 px-3.5 py-1.5 text-xs font-semibold text-sand-200 hover:bg-ink-800"
                    >
                      Mark Read
                    </button>
                  )}
                  {fb.status !== "replied" && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction({
                          action: "update_feedback",
                          id: fb.id,
                          status: "replied",
                        })
                      }
                      className="rounded-full bg-status-available px-3.5 py-1.5 text-xs font-semibold text-[#faf7f2]"
                    >
                      Mark Followed Up
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: OWNER SECURITY AUDIT LOG */}
      {activeTab === "audit" && isOwner && (
        <div className="rounded-2xl border hairline bg-ink-900 p-6">
          <h2 className="font-display text-xl text-sand-50">
            Chronological Staff &amp; System Audit Trail
          </h2>
          <div className="mt-4 divide-y divide-[#d5c8b4]/45 text-xs">
            {snapshot.auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <span className="mr-2 rounded bg-ink-800 px-2 py-0.5 font-mono text-[11px] font-bold text-gold-300">
                    {log.action}
                  </span>
                  <span className="text-sand-100">{log.summary}</span>
                </div>
                <span className="text-sand-300">
                  {log.actorName} ({log.actorRole}) ·{" "}
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* ROOM CATEGORY EDIT MODAL (owner only) — same veil/panel pattern as
          the Room Inspector: compact single-column panel, closes on backdrop
          click or Cancel. Occupied/reserved rooms require a second confirm. */}
      {editingRoomNum &&
        isOwner &&
        (() => {
          const item = snapshot.roomBoard.find((r) => r.room.number === editingRoomNum);
          if (!item) return null;
          const isOccupiedOrReserved =
            item.derivedStatus === "occupied" || item.derivedStatus === "reserved";
          const unchanged =
            targetCategory === item.category.slug &&
            (targetCategory !== "monthly-pg" ||
              (residentName.trim() === (item.room.residentName ?? "") &&
                pgOccupied === Boolean(item.room.pgOccupied)));
          return (
            <div
              className="modal-veil fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setEditingRoomNum(null);
                  setConfirmArmed(false);
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Edit Room ${item.room.number} category`}
                className="modal-panel max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-gold-500/25 bg-ink-950 p-6 sm:rounded-3xl"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl text-sand-50">Edit Room Category</h2>
                    <p className="mt-1 text-xs text-sand-200">
                      Room Number: <strong className="text-sand-50">{item.room.number}</strong>
                      {" · "}
                      {FLOOR_LABELS[item.room.floor] ?? `Floor ${item.room.floor}`}
                    </p>
                    <p className="mt-0.5 text-xs text-sand-200">
                      Current Category:{" "}
                      <strong className="text-gold-300">{item.category.name}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoomNum(null);
                      setConfirmArmed(false);
                    }}
                    className="rounded-full border hairline bg-ink-900 p-2 text-sand-200 hover:bg-ink-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-5">
                  <label className="block text-xs font-semibold text-sand-200">
                    Change Category To:
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {CATEGORY_OPTIONS.map((opt) => (
                      <button
                        key={opt.slug}
                        type="button"
                        onClick={() => {
                          setTargetCategory(opt.slug);
                          setConfirmArmed(false);
                        }}
                        className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                          targetCategory === opt.slug
                            ? "bg-gold-500 text-[#faf7f2]"
                            : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {targetCategory === "monthly-pg" && (
                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-sand-200">
                        Occupancy Status
                      </label>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {([
                          { value: true, label: "Occupied" },
                          { value: false, label: "Vacant / Available" },
                        ] as const).map((opt) => (
                          <button
                            key={String(opt.value)}
                            type="button"
                            onClick={() => {
                              setPgOccupied(opt.value);
                              setConfirmArmed(false);
                            }}
                            aria-pressed={pgOccupied === opt.value}
                            className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                              pgOccupied === opt.value
                                ? opt.value
                                  ? "bg-status-occupied text-[#faf7f2]"
                                  : "bg-status-available text-[#faf7f2]"
                                : "border hairline bg-ink-900 text-sand-200 hover:bg-ink-800"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[11px] text-sand-300">
                        PG occupancy is owner-managed only — it never creates a hotel
                        check-in, checkout, bill, or rent entry.
                      </p>
                    </div>
                    <div>
                      <label
                        htmlFor="resident-name-input"
                        className="block text-xs font-semibold text-sand-200"
                      >
                        Resident / Occupant Name
                      </label>
                      <input
                        id="resident-name-input"
                        type="text"
                        value={residentName}
                        onChange={(e) => {
                          setResidentName(e.target.value);
                          setConfirmArmed(false);
                        }}
                        placeholder="Enter the name of the person staying in this room."
                        maxLength={80}
                        className="field-input mt-1"
                        autoComplete="off"
                      />
                      <p className="mt-1.5 text-[11px] text-sand-300">
                        Saved against Room {item.room.number} only — every Monthly PG room
                        keeps its own resident. Leave blank if not yet assigned.
                      </p>
                    </div>
                  </div>
                )}

                {targetCategory === "monthly-pg" && !unchanged && (
                  <p className="mt-4 rounded-xl border border-gold-500/40 bg-gold-500/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-gold-300">
                    Monthly Room (PG): no nightly tariff is ever generated — rent stays
                    owner-managed. The room still counts toward occupancy but never toward
                    daily revenue, ADR, or tariff totals.
                  </p>
                )}

                {isOccupiedOrReserved && !unchanged && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl border border-status-reserved/40 bg-status-reserved/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-status-reserved">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Room {item.room.number} is currently{" "}
                      <strong>{item.derivedStatus === "occupied" ? "OCCUPIED" : "RESERVED"}</strong>
                      {item.activeStay ? ` by ${item.activeStay.guestName}` : ""}. Changing the
                      category does <strong>not</strong> affect the current guest&apos;s stay,
                      bill, or booking — it applies to future check-ins only.
                      {confirmArmed
                        ? " Press “Confirm — Change Anyway” to proceed."
                        : " Press “Save Changes” to continue — you will be asked to confirm once more."}
                    </span>
                  </p>
                )}

                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoomNum(null);
                      setConfirmArmed(false);
                    }}
                    className="flex-1 rounded-full border hairline bg-ink-900 px-4 py-2.5 text-xs font-semibold text-sand-200 hover:bg-ink-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy || unchanged}
                    onClick={handleSaveRoomCategory}
                    className="flex-1 rounded-full bg-gold-500 px-4 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600 disabled:opacity-50"
                  >
                    {unchanged
                      ? "No Change"
                      : confirmArmed
                        ? "Confirm — Change Anyway"
                        : "Save Changes"}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
