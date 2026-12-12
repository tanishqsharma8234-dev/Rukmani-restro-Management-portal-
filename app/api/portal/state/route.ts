import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { deriveRoomBoard, ensureFreshPmsState, readPmsState } from "@/lib/pms-store";
import { reconcileOrderTimers, snapshotOrderTimers } from "@/lib/order-timers";

export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 });
  }

  // Always serve the freshest persisted state (Supabase cloud doc or file).
  await ensureFreshPmsState();
  const state = readPmsState();
  // Keep the temporary in-memory prep timers aligned with live order statuses,
  // then share the anchor with every client (no financial data involved).
  reconcileOrderTimers(state.orders);
  const serverTime = Date.now();

  // Strict server-side Role-Based Security (matching PostgreSQL RLS rules):
  // Kitchen accounts ONLY see approved/preparing/ready orders (stripped of prices) + menu items.
  if (user.role === "kitchen") {
    const kitchenOrders = state.orders
      .filter((o) => ["approved", "preparing", "ready"].includes(o.status))
      .map((o) => ({
        ...o,
        subtotal: 0,
        items: o.items.map((it) => ({ ...it, unitPrice: 0 })),
      }));

    return NextResponse.json({
      user,
      roomBoard: [],
      categories: [],
      bookings: [],
      stays: [],
      menuItems: state.menuItems.map((m) => ({
        id: m.id,
        category: m.category,
        name: m.name,
        description: m.description,
        isVeg: m.isVeg,
        isAvailable: m.isAvailable,
      })),
      tables: state.tables,
      orders: kitchenOrders,
      bills: [],
      feedback: [],
      tallyExports: [],
      auditLogs: [],
      orderTimers: snapshotOrderTimers(kitchenOrders, serverTime),
      serverTime,
    });
  }

  const roomBoard = deriveRoomBoard(state);

  // Housekeeping sees ONLY the room board (no guest identity, no money, no orders).
  if (user.role === "housekeeping") {
    return NextResponse.json({
      user,
      roomBoard: roomBoard.map((item) => ({
        ...item,
        room: { ...item.room, residentName: undefined }, // PG resident identity is owner/management information
        activeStay: undefined,
        reservedBooking: undefined,
        unbilledRoomOrdersTotal: 0,
      })),
      categories: [],
      bookings: [],
      stays: [],
      menuItems: [],
      tables: [],
      orders: [],
      bills: [],
      feedback: [],
      tallyExports: [],
      auditLogs: [],
      orderTimers: {},
      serverTime,
    });
  }

  // Reception/Management see operational tables; Owner additionally sees
  // Tally exports & the security audit trail. Bills stay visible to
  // reception (they settle them) and management (operational reports).
  return NextResponse.json({
    user,
    roomBoard,
    categories: state.categories,
    bookings: state.bookings,
    stays: state.stays,
    menuItems: state.menuItems,
    tables: state.tables,
    orders: state.orders,
    bills: state.bills,
    feedback: state.feedback,
    tallyExports: user.role === "owner" ? state.tallyExports : [],
    auditLogs: user.role === "owner" ? state.auditLogs : [],
    orderTimers: snapshotOrderTimers(state.orders, serverTime),
    serverTime,
  });
}
