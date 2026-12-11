import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { ensureFreshPmsState, readPmsState } from "@/lib/pms-store";
import { allQrTargets, qrBaseUrl, qrUrlFor } from "@/lib/qr-targets";
import { supabaseConfigured } from "@/lib/supabase-orders";

/**
 * Staff-only: the canonical QR target list — every table/room code with its
 * server-built production URL. The management UI renders from THIS list so
 * printed codes always encode the correct production destination.
 */
export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  await ensureFreshPmsState();
  const state = readPmsState();
  const roomNumbers = state.rooms.map((r) => r.number);
  const targets = allQrTargets(roomNumbers)
    .filter((t) => {
      const rec = state.tables.find((x) => x.code === t.code);
      return rec?.isActive !== false;
    })
    .map((t) => ({ ...t, url: qrUrlFor(t.code) }));

  // Non-secret health probe: is the Supabase mirror reachable with the
  // configured server env vars? (booleans only — never the values)
  let supabaseReachable: boolean | null = null;
  if (supabaseConfigured()) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3500);
      const probe = await fetch(
        `${(process.env.SUPABASE_URL || "").replace(/\/+$/, "").trim()}/rest/v1/qr_tables?select=code&limit=1`,
        {
          headers: {
            apikey: (process.env.SUPABASE_SECRET_KEY || "").trim(),
            Authorization: `Bearer ${(process.env.SUPABASE_SECRET_KEY || "").trim()}`,
          },
          signal: ctrl.signal,
          cache: "no-store",
        }
      );
      clearTimeout(t);
      supabaseReachable = probe.ok;
    } catch {
      supabaseReachable = false;
    }
  }

  return NextResponse.json({
    baseUrl: qrBaseUrl(),
    totalCount: targets.length,
    tableCount: targets.filter((t) => t.type === "restaurant").length,
    roomCount: targets.filter((t) => t.type === "room").length,
    targets,
    supabase: { configured: supabaseConfigured(), reachable: supabaseReachable },
  });
}
