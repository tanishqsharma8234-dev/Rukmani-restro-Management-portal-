import { decodeSessionToken } from "@/lib/portal-auth";
import { ensureFreshPmsState, pmsStateChangeSeq } from "@/lib/pms-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Staff realtime channel (Server-Sent Events).
 *
 * Pushes a lightweight {"seq": n} frame whenever the shared PMS state changes
 * — whether the mutation happened on THIS instance or another staff member's
 * (cloud mode: detected via the Supabase document version). Clients refetch
 * /api/portal/state on each frame, so every connected dashboard stays live
 * without manual refresh. A slow polling fallback in the client covers any
 * environment where SSE is interrupted; EventSource auto-reconnects and we
 * always push the current fingerprint on (re)connect so nothing is missed.
 *
 * Auth: staff session via cookie, x-portal-session header, or ?session=
 * (EventSource cannot set headers; the token is the same signed payload).
 */
export async function GET(req: Request) {
  // Session: cookie/header first, then ?session= for native EventSource.
  const url = new URL(req.url);
  const qpToken = url.searchParams.get("session");
  let authed = false;
  if (qpToken) {
    authed = Boolean(decodeSessionToken(qpToken));
  }
  if (!authed) {
    const cookieHeader = req.headers.get("cookie") || "";
    const match = cookieHeader.match(/(?:^|;\s*)rukmani_portal_session=([^;]+)/);
    authed = Boolean(
      decodeSessionToken(match?.[1] ? decodeURIComponent(match[1]) : undefined)
    );
  }
  if (!authed) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let lastSeq = -1;

      const push = async () => {
        if (closed) return;
        try {
          // Refresh from the shared backend (Supabase version poll / file).
          await ensureFreshPmsState();
          const seq = pmsStateChangeSeq();
          if (seq !== lastSeq) {
            lastSeq = seq;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ seq, t: Date.now() })}\n\n`)
            );
          }
        } catch {
          // transient — next tick retries; stream stays alive
        }
      };

      void push(); // immediate fingerprint on connect
      const interval = setInterval(() => void push(), 2000);

      // Heartbeat comment keeps proxies from buffering/closing the stream.
      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: hb\n\n`));
        } catch {
          /* closed */
        }
      }, 15_000);

      // Hard cap: serverless-friendly. Client auto-reconnects via EventSource.
      const lifetime = setTimeout(() => {
        clearInterval(interval);
        clearInterval(heartbeat);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            /* already closed */
          }
        }
      }, 240_000);

      req.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        clearInterval(heartbeat);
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
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
