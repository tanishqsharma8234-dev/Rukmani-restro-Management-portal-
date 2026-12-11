import { ensureFreshPmsState, readPmsState } from "@/lib/pms-store";
import { reconcileOrderTimers, snapshotOrderTimers } from "@/lib/order-timers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Real-time order tracking stream (Server-Sent Events) for customer QR pages.
 *
 * Pushes the order status + shared in-memory prep-timer anchors once a second
 * so customers see "Order Received → Preparing → Ready" and the SAME live
 * MM:SS timer the kitchen sees — without ever refreshing the page.
 *
 * Timers live only in the server process memory (lib/order-timers.ts);
 * nothing is persisted to the state file or any database.
 *
 * Query: ?tableCode=T5  (all active orders for the table/room)
 *     or ?orderId=...   (a single order)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tableCode = searchParams.get("tableCode")?.trim().toUpperCase();
  const orderId = searchParams.get("orderId")?.trim();

  if (!tableCode && !orderId) {
    return Response.json(
      { error: "Provide tableCode or orderId to track." },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = () => {
        if (closed) return;
        // Refresh from the shared backend so customer tracking reflects staff
        // actions performed on other instances (cloud mode).
        void ensureFreshPmsState()
          .catch(() => {})
          .finally(() => {
            if (closed) return;
            try {
              const state = readPmsState();
          reconcileOrderTimers(state.orders);
          const serverTime = Date.now();

          let orders = state.orders;
          if (orderId) {
            orders = orders.filter(
              (o) => o.id === orderId || o.orderNumber === orderId
            );
          } else if (tableCode) {
            const cutoff = serverTime - 6 * 3600_000;
            orders = orders.filter(
              (o) =>
                o.tableCode.toUpperCase() === tableCode &&
                new Date(o.createdAt).getTime() >= cutoff &&
                o.status !== "billed"
            );
          }

          const payload = {
            serverTime,
            orders: orders.map((o) => ({
              id: o.id,
              orderNumber: o.orderNumber,
              status: o.status,
              tableCode: o.tableCode,
              tableLabel: o.tableLabel,
            })),
            orderTimers: snapshotOrderTimers(orders, serverTime),
          };
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
            } catch {
              // transient read error — keep the stream alive, next tick retries
            }
          });
      };

      push(); // immediate first frame
      const interval = setInterval(push, 1000);
      // Hard cap per connection; the browser's EventSource auto-reconnects.
      const lifetime = setTimeout(() => {
        clearInterval(interval);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        }
      }, 30 * 60_000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        clearTimeout(lifetime);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
