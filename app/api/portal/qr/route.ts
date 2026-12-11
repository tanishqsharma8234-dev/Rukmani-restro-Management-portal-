import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { ensureFreshPmsState, readPmsState } from "@/lib/pms-store";
import { qrUrlFor } from "@/lib/qr-targets";

/**
 * Staff-only QR image generator.
 *
 * Preferred mode: ?code=T3 (or R303) — the URL is built server-side from the
 * canonical production base, so a QR can never be mis-bound to the wrong
 * table or accidentally encode a localhost/dev origin.
 * Legacy mode: ?url=... is kept for backwards compatibility.
 *
 * format=svg (default) | png (print-resolution, use &size= up to 1200)
 */
export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get("format") || "svg").toLowerCase();
  const size = Math.min(
    1200,
    Math.max(160, parseInt(searchParams.get("size") || (format === "png" ? "600" : "240"), 10) || 600)
  );

  let targetUrl: string | null = null;
  let fileTag = "custom";
  const code = searchParams.get("code")?.trim().toUpperCase();
  if (code) {
    await ensureFreshPmsState();
    const state = readPmsState();
    const table = state.tables.find((t) => t.code === code && t.isActive);
    if (!table) {
      return NextResponse.json({ error: `Unknown table/room code: ${code}` }, { status: 404 });
    }
    targetUrl = qrUrlFor(table.code);
    fileTag = table.code.toLowerCase();
  } else {
    targetUrl = searchParams.get("url");
  }
  if (!targetUrl) {
    return NextResponse.json({ error: "Provide code or url." }, { status: 400 });
  }

  try {
    if (format === "png") {
      const buf = await QRCode.toBuffer(targetUrl, {
        type: "png",
        width: size,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#1b1612", light: "#faf7f2" },
      });
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `inline; filename="rukmani-qr-${fileTag}.png"`,
          "Cache-Control": "private, max-age=300",
        },
      });
    }

    const svg = await QRCode.toString(targetUrl, {
      type: "svg",
      margin: 1,
      width: size,
      color: { dark: "#1b1612", light: "#faf7f2" },
    });
    return new NextResponse(svg, {
      status: 200,
      headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=300" },
    });
  } catch {
    return NextResponse.json({ error: "Failed to generate QR code" }, { status: 500 });
  }
}
