/**
 * Supabase mirror for QR customer orders (server-side ONLY).
 *
 * The portal's fast JSON store remains the live read-model for the staff
 * dashboards (reception / KDS / billing). When SUPABASE_URL +
 * SUPABASE_SECRET_KEY are configured, every QR order and every status change
 * is also persisted to Supabase — the durable system of record that survives
 * Vercel cold starts and redeploys.
 *
 * Security: the secret key NEVER ships to the browser (this module is only
 * imported by API routes). The Supabase tables have RLS enabled with zero
 * public policies, so only this server-side key can read or write them.
 *
 * Uses plain PostgREST via fetch — no SDK dependency.
 */

import type { OrderRecord } from "./pms-types";

const SUPA_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPA_KEY = (process.env.SUPABASE_SECRET_KEY || "").trim();

export function supabaseConfigured(): boolean {
  return Boolean(SUPA_URL && SUPA_KEY);
}

function headers(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SUPA_KEY,
    Authorization: `Bearer ${SUPA_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

function orderTypeOf(order: OrderRecord): "DINE_IN" | "ROOM_SERVICE" {
  return order.tableType === "room" ? "ROOM_SERVICE" : "DINE_IN";
}

async function supaFetch(
  path: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(`${SUPA_URL}/rest/v1/${path}`, {
      ...init,
      signal: ctrl.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(t);
  }
}

/**
 * Idempotently persist an order (and its items) to Supabase.
 * Safe to call repeatedly — upserts on order_number and rebuilds the items.
 * Returns true when the order is durably stored in Supabase.
 */
export async function mirrorOrderToSupabase(order: OrderRecord): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  try {
    const orderRow = {
      order_number: order.orderNumber,
      table_code: order.tableCode,
      table_label: order.tableLabel,
      order_type: orderTypeOf(order),
      status: order.status,
      customer_name: order.customerName ?? null,
      customer_note: order.customerNote ?? null,
      subtotal: order.subtotal,
      client_token: order.clientToken ?? null,
      created_at: order.createdAt,
      updated_at: order.updatedAt,
      approved_at: order.approvedAt ?? null,
      kitchen_started_at: order.kitchenStartedAt ?? null,
      ready_at: order.readyAt ?? null,
      served_at: order.servedAt ?? null,
      billed_at: order.billedAt ?? null,
    };

    const upsert = await supaFetch("qr_orders?on_conflict=order_number", {
      method: "POST",
      headers: headers({
        Prefer: "resolution=merge-duplicates,return=representation",
      }),
      body: JSON.stringify(orderRow),
    });
    if (!upsert.ok) {
      console.error("[supabase-mirror] order upsert failed:", upsert.status, await upsert.text());
      return false;
    }
    const rows = (await upsert.json()) as { id: string }[];
    const orderUuid = rows[0]?.id;
    if (!orderUuid) return false;

    // Items are written ONLY here, at creation time (idempotent rebuild:
    // delete-then-insert). Status changes later use mirrorOrderStatusToSupabase,
    // which never touches items — so concurrent status updates can never
    // duplicate them.
    await supaFetch(`qr_order_items?order_id=eq.${orderUuid}`, {
      method: "DELETE",
      headers: headers(),
    });
    if (order.items.length) {
      const ins = await supaFetch("qr_order_items", {
        method: "POST",
        headers: headers({ Prefer: "return=minimal" }),
        body: JSON.stringify(
          order.items.map((i) => ({
            order_id: orderUuid,
            item_id: i.itemId,
            item_name: i.itemName,
            unit_price: i.unitPrice,
            qty: i.qty,
            note: i.note ?? null,
          }))
        ),
      });
      if (!ins.ok) {
        console.error("[supabase-mirror] items insert failed:", ins.status, await ins.text());
        return false;
      }
    }
    return true;
  } catch (err) {
    console.error("[supabase-mirror] error:", err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * Race-safe status mirror: PATCHes only status + timestamps by order_number.
 * Never touches items, so concurrent/rapid status changes are idempotent
 * (last write wins) and cannot duplicate order rows or item rows.
 */
export async function mirrorOrderStatusToSupabase(order: OrderRecord): Promise<boolean> {
  if (!supabaseConfigured()) return false;
  try {
    const res = await supaFetch(
      `qr_orders?order_number=eq.${encodeURIComponent(order.orderNumber)}`,
      {
        method: "PATCH",
        headers: headers({ Prefer: "return=minimal" }),
        body: JSON.stringify({
          status: order.status,
          updated_at: order.updatedAt,
          approved_at: order.approvedAt ?? null,
          kitchen_started_at: order.kitchenStartedAt ?? null,
          ready_at: order.readyAt ?? null,
          served_at: order.servedAt ?? null,
          billed_at: order.billedAt ?? null,
        }),
      }
    );
    if (!res.ok) {
      console.error("[supabase-mirror] status patch failed:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[supabase-mirror] status error:", err instanceof Error ? err.message : err);
    return false;
  }
}
