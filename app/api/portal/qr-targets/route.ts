import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { readPmsState } from "@/lib/pms-store";
import { allQrTargets, qrBaseUrl, qrUrlFor } from "@/lib/qr-targets";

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

  const state = readPmsState();
  const roomNumbers = state.rooms.map((r) => r.number);
  const targets = allQrTargets(roomNumbers)
    .filter((t) => {
      const rec = state.tables.find((x) => x.code === t.code);
      return rec?.isActive !== false;
    })
    .map((t) => ({ ...t, url: qrUrlFor(t.code) }));

  return NextResponse.json({
    baseUrl: qrBaseUrl(),
    totalCount: targets.length,
    tableCount: targets.filter((t) => t.type === "restaurant").length,
    roomCount: targets.filter((t) => t.type === "room").length,
    targets,
  });
}
