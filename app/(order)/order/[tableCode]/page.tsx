import Link from "next/link";
import { AlertCircle } from "lucide-react";
import QrOrderClient from "@/components/order/QrOrderClient";
import { ensureFreshPmsState, getActiveOrdersForTable, readPmsState } from "@/lib/pms-store";

export const dynamic = "force-dynamic";

export default async function OrderPage({
  params,
}: {
  params: Promise<{ tableCode: string }>;
}) {
  const { tableCode } = await params;
  const normalized = tableCode.trim().toUpperCase();
  await ensureFreshPmsState();
  const state = readPmsState();
  const table = state.tables.find((t) => t.code.toUpperCase() === normalized && t.isActive);

  if (!table) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
        <AlertCircle className="h-10 w-10 text-terracotta-500" />
        <h1 className="mt-3 font-display text-3xl text-sand-50">
          QR Code Not Recognised ({tableCode})
        </h1>
        <p className="mt-2 text-sm text-sand-200">
          Valid restaurant codes are <strong>T1 – T16</strong> and in-room codes are{" "}
          <strong>R101 – R309</strong>.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/order/T1"
            className="rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2]"
          >
            Open Table 1 (T1)
          </Link>
          <Link
            href="/order/R303"
            className="rounded-full border border-gold-500/45 px-5 py-2.5 text-xs font-semibold text-gold-300"
          >
            Open Room 303 (R303)
          </Link>
        </div>
      </main>
    );
  }

  const activeOrders = getActiveOrdersForTable(normalized, 6);

  return (
    <QrOrderClient
      initialTable={table}
      initialMenuItems={state.menuItems}
      initialActiveOrders={activeOrders}
    />
  );
}
