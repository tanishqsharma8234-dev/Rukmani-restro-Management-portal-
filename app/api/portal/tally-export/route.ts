import { NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/portal-auth";
import { buildTallyExportFile } from "@/lib/pms-store";

export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "owner") {
    return NextResponse.json(
      { error: "Only the Owner account can export Tally sales files." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const today = new Date().toISOString().split("T")[0];
  const dateFrom = searchParams.get("dateFrom") || today;
  const dateTo = searchParams.get("dateTo") || today;
  const format = searchParams.get("format") === "csv" ? "csv" : "xml";

  const exported = buildTallyExportFile({
    dateFrom,
    dateTo,
    format,
    actorName: user.fullName,
    actorRole: user.role,
  });

  return new NextResponse(exported.content, {
    status: 200,
    headers: {
      "Content-Type": exported.contentType,
      "Content-Disposition": `attachment; filename="${exported.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
