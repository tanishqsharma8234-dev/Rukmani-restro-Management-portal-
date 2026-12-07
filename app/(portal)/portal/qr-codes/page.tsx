"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Printer, QrCode } from "lucide-react";
import { usePortalState } from "@/components/portal/usePortalState";

export default function PortalQrStandeesPage() {
  const { snapshot, loading, error } = usePortalState(15000);
  const [filterType, setFilterType] = useState<"all" | "restaurant" | "room">("all");
  const [baseOrigin, setBaseOrigin] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : "https://hotelrukmani.com"
  );

  if (loading && !snapshot) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Generating QR Standees…
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load QR tables."}
      </div>
    );
  }

  const visibleTables = snapshot.tables.filter((t) =>
    filterType === "all" ? true : t.type === filterType
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
            8 Restaurant Tables (T1–T8) · 18 Guest Rooms (Floors 1–3)
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            Printable QR Ordering Standees
          </h1>
          <p className="mt-1 text-sm text-sand-200">
            Every QR code is generated offline on your server and links directly to{" "}
            <code className="rounded bg-ink-800 px-1.5 py-0.5 text-xs">/order/[code]</code>{" "}
            with zero login required for guests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
        >
          <Printer className="h-4 w-4" /> Print Visible Standees
        </button>
      </div>

      {/* Filter + Base Domain Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border hairline bg-ink-900 p-4 print:hidden">
        <div className="flex flex-wrap gap-2">
          {[
            { key: "all", label: "All 26 Codes" },
            { key: "restaurant", label: "Restaurant Tables (T1–T8)" },
            { key: "room", label: "Guest Rooms (R101–R309)" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterType(tab.key as "all" | "restaurant" | "room")}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterType === tab.key
                  ? "bg-gold-500 text-[#faf7f2]"
                  : "border hairline bg-ink-950 text-sand-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="font-semibold text-sand-200">QR Target Domain:</label>
          <input
            type="text"
            value={baseOrigin}
            onChange={(e) => setBaseOrigin(e.target.value)}
            className="w-64 rounded-xl border hairline bg-ink-950 px-3 py-1.5 text-xs text-sand-50"
          />
        </div>
      </div>

      {/* Printable QR Standee Grid */}
      <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
        {visibleTables.map((t) => {
          const fullUrl = `${baseOrigin.replace(/\/$/, "")}/order/${t.code}`;
          const qrSrc = `/api/portal/qr?url=${encodeURIComponent(fullUrl)}`;

          return (
            <div
              key={t.code}
              className="flex flex-col items-center rounded-3xl border hairline bg-ink-900 p-6 text-center break-inside-avoid print:border-stone-300 print:bg-white"
            >
              <p className="font-display text-xs font-semibold uppercase tracking-[0.26em] text-gold-400">
                RUKMANI RESTRO &amp; HOTEL
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-sand-50">
                {t.label}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-sand-300">
                {t.type === "room" ? "24×7 In-Room Dining" : "Scan to Order Fresh Food"}
              </p>

              <div className="my-4 rounded-2xl border hairline bg-[#faf7f2] p-3 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrSrc}
                  alt={`QR Code for ${t.label}`}
                  width={168}
                  height={168}
                  className="h-42 w-42"
                />
              </div>

              <span className="inline-flex items-center gap-1 rounded-full bg-ink-800 px-3 py-1 font-mono text-xs font-semibold text-gold-300">
                <QrCode className="h-3 w-3" /> /order/{t.code}
              </span>

              <Link
                href={`/order/${t.code}`}
                target="_blank"
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-gold-300 underline print:hidden"
              >
                Open Live Menu <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
