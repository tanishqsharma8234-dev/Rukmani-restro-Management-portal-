import { NextResponse } from "next/server";
import { z } from "zod";
import { createOrderInStore, ensureFreshPmsState, readPmsState, withPmsStateTxn } from "@/lib/pms-store";
import { reconcileOrderTimers, snapshotOrderTimers } from "@/lib/order-timers";
import {
  mirrorOrderToSupabase,
  supabaseConfigured,
} from "@/lib/supabase-orders";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tableCode = searchParams.get("tableCode")?.trim().toUpperCase();
  const orderId = searchParams.get("orderId")?.trim();

  await ensureFreshPmsState();
  const state = readPmsState();
  reconcileOrderTimers(state.orders);
  const serverTime = Date.now();

  if (orderId) {
    const ord = state.orders.find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!ord) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({
      order: ord,
      orderTimers: snapshotOrderTimers([ord], serverTime),
      serverTime,
    });
  }

  if (tableCode) {
    const table = state.tables.find((t) => t.code.toUpperCase() === tableCode && t.isActive);
    if (!table) {
      return NextResponse.json({ error: "Invalid QR table or room code" }, { status: 404 });
    }
    // Return active recent orders for this table/room (last 6 hours, non-billed)
    const cutoff = Date.now() - 6 * 3600_000;
    const activeOrders = state.orders.filter(
      (o) =>
        o.tableCode.toUpperCase() === tableCode &&
        new Date(o.createdAt).getTime() >= cutoff &&
        o.status !== "billed"
    );

    return NextResponse.json({
      table,
      menuItems: state.menuItems,
      activeOrders,
      orderTimers: snapshotOrderTimers(activeOrders, serverTime),
      serverTime,
    });
  }

  return NextResponse.json({
    menuItems: state.menuItems.filter((m) => m.isAvailable),
    serverTime,
  });
}

const CreateQrOrderSchema = z.object({
  tableCode: z.string().trim().min(2).max(12),
  customerName: z.string().trim().max(80).optional(),
  customerNote: z.string().trim().max(300).optional(),
  // Idempotency key from the customer device — repeated submits (double-tap,
  // flaky network retry) with the same token return the original order.
  clientToken: z.string().trim().min(8).max(64).optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        qty: z.number().int().min(1).max(30),
        note: z.string().trim().max(140).optional(),
      })
    )
    .min(1, "Add at least one dish to place an order."),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = CreateQrOrderSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid order request" },
        { status: 400 }
      );
    }

    const order = await withPmsStateTxn(() =>
      createOrderInStore({
        tableCode: parsed.data.tableCode,
        customerName: parsed.data.customerName,
        customerNote: parsed.data.customerNote,
        items: parsed.data.items,
        autoApprove: false,
        actorRole: "guest",
        clientToken: parsed.data.clientToken,
      })
    );

    // Persist to Supabase (durable record). The portal store stays the live
    // read-model; failure to mirror never loses the customer's order.
    const persistedToSupabase = await mirrorOrderToSupabase(order);

    return NextResponse.json({
      ok: true,
      order,
      persistedToSupabase,
      supabaseConfigured: supabaseConfigured(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not place order." },
      { status: 400 }
    );
  }
}
