import { NextResponse } from "next/server";
import QRCode from "qrcode";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetUrl = searchParams.get("url") || "https://hotelrukmani.com/order/T1";

  try {
    const svg = await QRCode.toString(targetUrl, {
      type: "svg",
      margin: 1,
      width: 240,
      color: {
        dark: "#1b1612",
        light: "#faf7f2",
      },
    });

    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to generate QR SVG" }, { status: 500 });
  }
}
