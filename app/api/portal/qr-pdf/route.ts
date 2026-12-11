import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { ensureFreshPmsState, readPmsState } from "@/lib/pms-store";
import { allQrTargets, qrBaseUrl, qrUrlFor } from "@/lib/qr-targets";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Owner/Management only: one printable A4 PDF containing ALL QR standees —
 * 16 restaurant tables + 18 room-service codes, each labelled with its
 * table/room number and its encoded production URL. 9 standees per page
 * (3×3 grid) with cut guides; QR PNGs embedded at print resolution.
 */
export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role !== "owner" && user.role !== "management") {
    return NextResponse.json({ error: "Only owner/management can export QR codes." }, { status: 403 });
  }

  await ensureFreshPmsState();
  const state = readPmsState();
  const targets = allQrTargets(state.rooms.map((r) => r.number)).filter((t) => {
    const rec = state.tables.find((x) => x.code === t.code);
    return rec?.isActive !== false;
  });

  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  // A4 portrait in points
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 36;
  const COLS = 3;
  const ROWS = 3;
  const cellW = (PAGE_W - MARGIN * 2) / COLS;
  const cellH = (PAGE_H - MARGIN * 2) / ROWS;
  const QR_SIZE = 118;
  const ink = rgb(0.106, 0.086, 0.07); // #1b1612
  const gold = rgb(0.55, 0.42, 0.18);
  const guide = rgb(0.82, 0.8, 0.76);

  for (let i = 0; i < targets.length; i++) {
    if (i % (COLS * ROWS) === 0) doc.addPage([PAGE_W, PAGE_H]);
    const page = doc.getPages()[doc.getPageCount() - 1];
    const t = targets[i];
    const slot = i % (COLS * ROWS);
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    const x0 = MARGIN + col * cellW;
    const yTop = PAGE_H - MARGIN - row * cellH; // top edge of this cell
    const cx = x0 + cellW / 2;

    // cut guide
    page.drawRectangle({
      x: x0 + 3,
      y: yTop - cellH + 3,
      width: cellW - 6,
      height: cellH - 6,
      borderColor: guide,
      borderWidth: 0.75,
    });

    // brand
    const brand = "RUKMANI RESTRO & HOTEL";
    page.drawText(brand, {
      x: cx - fontBold.widthOfTextAtSize(brand, 8.5) / 2,
      y: yTop - 22,
      size: 8.5,
      font: fontBold,
      color: gold,
    });

    // table / room label
    const labelSize = 17;
    page.drawText(t.label, {
      x: cx - fontBold.widthOfTextAtSize(t.label, labelSize) / 2,
      y: yTop - 44,
      size: labelSize,
      font: fontBold,
      color: ink,
    });

    // sub-caption
    const caption = t.type === "room" ? "24x7 In-Room Dining" : "Scan to Order";
    page.drawText(caption, {
      x: cx - font.widthOfTextAtSize(caption, 7.5) / 2,
      y: yTop - 57,
      size: 7.5,
      font,
      color: ink,
    });

    // QR image
    const pngBuf = await QRCode.toBuffer(qrUrlFor(t.code), {
      type: "png",
      width: 600,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1b1612", light: "#ffffff" },
    });
    const png = await doc.embedPng(pngBuf);
    page.drawImage(png, {
      x: cx - QR_SIZE / 2,
      y: yTop - 70 - QR_SIZE,
      width: QR_SIZE,
      height: QR_SIZE,
    });

    // encoded URL + code tag
    const url = qrUrlFor(t.code);
    page.drawText(url, {
      x: cx - fontMono.widthOfTextAtSize(url, 5.8) / 2,
      y: yTop - 82 - QR_SIZE,
      size: 5.8,
      font: fontMono,
      color: ink,
    });
    const tag = `/order/${t.code}`;
    page.drawText(tag, {
      x: cx - fontBold.widthOfTextAtSize(tag, 8) / 2,
      y: yTop - 96 - QR_SIZE,
      size: 8,
      font: fontBold,
      color: gold,
    });
  }

  // Footer on every page
  const footer = `Generated ${new Date().toISOString().slice(0, 10)} · Base: ${qrBaseUrl()} · ${targets.length} codes (16 tables + ${targets.length - 16} rooms)`;
  for (const page of doc.getPages()) {
    page.drawText(footer, {
      x: MARGIN,
      y: 16,
      size: 6.5,
      font,
      color: rgb(0.45, 0.43, 0.4),
    });
  }

  const bytes = await doc.save();
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="rukmani-qr-standees-all-${targets.length}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
