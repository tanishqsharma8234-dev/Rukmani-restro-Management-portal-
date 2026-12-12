import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import {
  changeRoomCategoryInStore,
  checkInGuestInStore,
  reportMaintenanceInStore,
  resolveMaintenanceInStore,
  checkOutStayInStore,
  createBookingInStore,
  createOrderInStore,
  readPmsState,
  setRoomHousekeepingInStore,
  settleOrderBillInStore,
  updateBookingInStore,
  updateCategoryTariffInStore,
  updateFeedbackStatusInStore,
  updateOrderStatusInStore,
  upsertMenuItemInStore,
  withPmsStateTxn,
} from "@/lib/pms-store";
import { mirrorOrderStatusToSupabase, mirrorOrderToSupabase } from "@/lib/supabase-orders";
import type {
  BillPaymentMode,
  BookingSource,
  RoomCategorySlug,
  BookingStatus,
  FeedbackStatus,
  MenuCategoryName,
  OrderStatus,
  PaymentStatus,
  StaffRole,
} from "@/lib/pms-types";

export async function POST(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "");

    // Kitchen role can ONLY execute update_order_status
    // Server-side role → action permission matrix (UI hiding is cosmetic only).
    const ROLE_PERMISSIONS: Record<StaffRole, readonly string[]> = {
      owner: ["*"],
      management: [
        "check_in",
        "check_out",
        "set_housekeeping",
        "report_maintenance",
        "resolve_maintenance",
        "create_staff_booking",
        "update_booking",
        "create_pos_order",
        "update_order_status",
        "settle_order_bill",
        "upsert_menu_item",
        "update_feedback",
      ],
      reception: [
        "check_in",
        "check_out",
        "set_housekeeping",
        "report_maintenance",
        "create_staff_booking",
        "update_booking",
        "create_pos_order",
        "update_order_status",
        "settle_order_bill",
        "update_feedback",
      ],
      kitchen: ["update_order_status"],
      housekeeping: ["set_housekeeping", "report_maintenance"],
    };
    const allowed = ROLE_PERMISSIONS[user.role];
    if (!allowed.includes("*") && !allowed.includes(action)) {
      return NextResponse.json(
        {
          error: `The ${user.role} role is not permitted to perform "${action.replaceAll("_", " ")}".`,
        },
        { status: 403 }
      );
    }
    // Ownership-level actions are owner-only even inside the wildcard list.
    if (action === "update_tariff" && user.role !== "owner") {
      return NextResponse.json(
        { error: "Only the Owner can change room tariffs." },
        { status: 403 }
      );
    }
    if (action === "change_room_category" && user.role !== "owner") {
      return NextResponse.json(
        { error: "Only the Owner can change room categories." },
        { status: 403 }
      );
    }

    // All mutations run inside a version-checked transaction: fresh read →
    // validated business logic → atomic persist (Supabase when configured).
    // Concurrent-update conflicts retry against the newest state; business
    // rule violations throw straight to the 400 handler below.
    return await withPmsStateTxn(() => {
      switch (action) {
      case "check_in": {
        const stay = checkInGuestInStore({
          roomNumber: String(body.roomNumber),
          bookingId: body.bookingId ? String(body.bookingId) : undefined,
          guestName: String(body.guestName || ""),
          guestPhone: String(body.guestPhone || ""),
          guests: Number(body.guests || 2),
          expectedCheckoutDate: String(body.expectedCheckoutDate || ""),
          idProofNote: body.idProofNote ? String(body.idProofNote) : undefined,
          advancePaid: Number(body.advancePaid || 0),
          remarks: body.remarks ? String(body.remarks) : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, stay });
      }

      case "check_out": {
        const result = checkOutStayInStore({
          stayId: String(body.stayId),
          nightsOverride: body.nightsOverride ? Number(body.nightsOverride) : undefined,
          paymentMode: (body.paymentMode || "upi") as Exclude<
            BillPaymentMode,
            "room_charge"
          >,
          customerGstin: body.customerGstin ? String(body.customerGstin) : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, ...result });
      }

      case "set_housekeeping": {
        const hk = ["clean", "cleaning", "dirty"].includes(String(body.housekeeping))
          ? (String(body.housekeeping) as "clean" | "cleaning" | "dirty")
          : "clean";
        const room = setRoomHousekeepingInStore({
          roomNumber: String(body.roomNumber),
          housekeeping: hk,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, room });
      }

      case "report_maintenance": {
        const room = reportMaintenanceInStore({
          roomNumber: String(body.roomNumber),
          issue: String(body.issue || ""),
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, room });
      }

      case "resolve_maintenance": {
        const room = resolveMaintenanceInStore({
          roomNumber: String(body.roomNumber),
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, room });
      }

      case "create_staff_booking": {
        const requestedSlug = String(body.categorySlug || "");
        if (!["deluxe-non-ac", "executive-ac", "monthly-pg"].includes(requestedSlug)) {
          return NextResponse.json(
            { error: "Unknown room category. Choose Executive AC, Executive Non-AC, or Monthly Room (PG)." },
            { status: 400 }
          );
        }
        const created = createBookingInStore({
          categorySlug: requestedSlug as RoomCategorySlug,
          checkIn: String(body.checkIn),
          checkOut: String(body.checkOut),
          guests: Number(body.guests || 2),
          guestName: String(body.guestName || ""),
          guestPhone: String(body.guestPhone || ""),
          guestEmail: body.guestEmail ? String(body.guestEmail) : undefined,
          specialRequests: body.specialRequests ? String(body.specialRequests) : undefined,
          source: (body.source || "phone") as BookingSource,
          advancePaid: Number(body.advancePaid || 0),
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, ...created });
      }

      case "update_booking": {
        const bkg = updateBookingInStore({
          bookingId: String(body.bookingId),
          status: body.status as BookingStatus | undefined,
          paymentStatus: body.paymentStatus as PaymentStatus | undefined,
          advancePaid:
            typeof body.advancePaid === "number" ? body.advancePaid : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, booking: bkg });
      }

      case "create_pos_order": {
        const order = createOrderInStore({
          tableCode: String(body.tableCode || "T1"),
          items: Array.isArray(body.items) ? body.items : [],
          customerName: body.customerName ? String(body.customerName) : undefined,
          customerNote: body.customerNote ? String(body.customerNote) : undefined,
          autoApprove: true,
          actorName: user.fullName,
          actorRole: user.role,
        });
        void mirrorOrderToSupabase(order);
        return NextResponse.json({ ok: true, order });
      }

      case "update_order_status": {
        const order = updateOrderStatusInStore({
          orderId: String(body.orderId),
          status: String(body.status) as OrderStatus,
          actorName: user.fullName,
          actorRole: user.role,
        });
        // Status-only mirror: never rebuilds items → race-safe.
        void mirrorOrderStatusToSupabase(order);
        return NextResponse.json({ ok: true, order });
      }

      case "settle_order_bill": {
        const res = settleOrderBillInStore({
          orderId: String(body.orderId),
          paymentMode: (body.paymentMode || "upi") as BillPaymentMode,
          customerName: body.customerName ? String(body.customerName) : undefined,
          customerPhone: body.customerPhone ? String(body.customerPhone) : undefined,
          customerGstin: body.customerGstin ? String(body.customerGstin) : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, ...res });
      }

      case "upsert_menu_item": {
        if (user.role !== "owner" && body.priceChanged) {
          return NextResponse.json(
            { error: "Only the Owner can modify menu pricing." },
            { status: 403 }
          );
        }
        // Merge semantics: updates fall back to the existing record per-field,
        // so a bare Sold-Out toggle ({ id, isAvailable }) never wipes data.
        const existing = body.id
          ? readPmsState().menuItems.find((m) => m.id === String(body.id))
          : undefined;
        const name = body.name !== undefined ? String(body.name) : (existing?.name ?? "");
        if (!existing && !name.trim()) {
          return NextResponse.json(
            { error: "Dish name is required when adding a new menu item." },
            { status: 400 }
          );
        }
        const item = upsertMenuItemInStore({
          id: body.id ? String(body.id) : undefined,
          category: (body.category !== undefined
            ? String(body.category)
            : (existing?.category ?? "Main Course")) as MenuCategoryName,
          name,
          description:
            body.description !== undefined
              ? String(body.description)
              : (existing?.description ?? ""),
          price: body.price !== undefined ? Number(body.price) : (existing?.price ?? 0),
          isVeg: body.isVeg !== undefined ? body.isVeg !== false : (existing?.isVeg ?? true),
          isAvailable:
            body.isAvailable !== undefined
              ? body.isAvailable !== false
              : (existing?.isAvailable ?? true),
          popular:
            body.popular !== undefined ? Boolean(body.popular) : (existing?.popular ?? false),
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, item });
      }

      case "update_tariff": {
        if (user.role !== "owner") {
          return NextResponse.json(
            { error: "Only the Owner can update room category tariffs." },
            { status: 403 }
          );
        }
        if (body.slug === "monthly-pg") {
          return NextResponse.json(
            { error: "Monthly Room (PG) has no nightly tariff — the rental is managed separately by the owner." },
            { status: 400 }
          );
        }
        const category = updateCategoryTariffInStore({
          slug: body.slug === "deluxe-non-ac" ? "deluxe-non-ac" : "executive-ac",
          pricePerNight: Number(body.pricePerNight || 1350),
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, category });
      }

      case "change_room_category": {
        const slug = String(body.categorySlug || "");
        if (!["deluxe-non-ac", "executive-ac", "monthly-pg"].includes(slug)) {
          return NextResponse.json(
            { error: "Unknown room category. Choose AC, Non-AC, or Monthly PG." },
            { status: 400 }
          );
        }
        const result = changeRoomCategoryInStore({
          roomNumber: String(body.roomNumber || ""),
          categorySlug: slug as RoomCategorySlug,
          residentName:
            body.residentName !== undefined ? String(body.residentName) : undefined,
          pgOccupied:
            body.pgOccupied !== undefined ? Boolean(body.pgOccupied) : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, ...result });
      }

      case "update_feedback": {
        const fb = updateFeedbackStatusInStore({
          id: String(body.id),
          status: (body.status || "read") as FeedbackStatus,
          staffReplyNote: body.staffReplyNote ? String(body.staffReplyNote) : undefined,
          actorName: user.fullName,
          actorRole: user.role,
        });
        return NextResponse.json({ ok: true, feedback: fb });
      }

      default:
        return NextResponse.json(
          { error: `Unsupported action: ${action}` },
          { status: 400 }
        );
      }
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Operation failed." },
      { status: 400 }
    );
  }
}
