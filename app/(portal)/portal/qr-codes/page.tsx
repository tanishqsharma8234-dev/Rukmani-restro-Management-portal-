"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BedDouble,
  Download,
  ExternalLink,
  FileDown,
  Globe,
  Printer,
  QrCode,
  UtensilsCrossed,
} from "lucide-react";
import { portalFetch } from "@/components/portal/client-session";

interface QrTarget {
  code: string;
  label: string;
  type: "restaurant" | "room";
  roomNumber?: string;
  url: string;
}

interface TargetsResponse {
  baseUrl: string;
  totalCount: number;
  tableCount: number;
  roomCount: number;
  targets: QrTarget[];
}

function qrImg(code: string, size: number) {
  return `/api/portal/qr?code=${encodeURIComponent(code)}&format=png&size=${size}`;
}

export default function PortalQrStandeesPage() {
  const [data, setData] = useState<TargetsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<"all" | "restaurant" | "room">("all");

  useEffect(() => {
    let cancelled = false;
    portalFetch("/api/portal/qr-targets", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Unable to load QR targets.");
        if (!cancelled) setData(body as TargetsResponse);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Unable to load QR targets."));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data && !error) {
    return (
      <div className="rounded-2xl border hairline bg-ink-900 p-8 text-sm text-sand-200">
        Generating QR Standees…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-status-cleaning/40 bg-status-cleaning/10 p-6 text-sm text-status-cleaning">
        {error || "Unable to load QR targets."}
      </div>
    );
  }

  const tables = data.targets.filter((t) => t.type === "restaurant");
  const rooms = data.targets.filter((t) => t.type === "room");
  const visibleTables =
    filterType === "room" ? [] : tables;
  const visibleRooms = filterType === "restaurant" ? [] : rooms;

  function StandeeCard({ t }: { t: QrTarget }) {
    return (
      <div className="flex flex-col items-center rounded-3xl border hairline bg-ink-900 p-6 text-center break-inside-avoid print:border-stone-300 print:bg-white">
        <p className="font-display text-xs font-semibold uppercase tracking-[0.26em] text-gold-400">
          RUKMANI RESTRO &amp; HOTEL
        </p>
        <p className="mt-1 font-display text-2xl font-bold text-sand-50">{t.label}</p>
        <p className="text-[11px] uppercase tracking-wider text-sand-300">
          {t.type === "room" ? "24×7 In-Room Dining" : "Scan to Order Fresh Food"}
        </p>

        <div className="my-4 rounded-2xl border hairline bg-[#faf7f2] p-3 shadow-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrImg(t.code, 320)}
            alt={`QR Code for ${t.label} → ${t.url}`}
            width={168}
            height={168}
            className="h-42 w-42"
          />
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-ink-800 px-3 py-1 font-mono text-xs font-semibold text-gold-300">
          <QrCode className="h-3 w-3" /> /order/{t.code}
        </span>
        <span className="mt-1.5 max-w-full truncate font-mono text-[10px] text-sand-300 print:text-stone-500" title={t.url}>
          {t.url}
        </span>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 print:hidden">
          <a
            href={qrImg(t.code, 1000)}
            download={`rukmani-qr-${t.code.toLowerCase()}.png`}
            className="inline-flex items-center gap-1 rounded-full bg-gold-500 px-3 py-1.5 text-[11px] font-semibold text-[#faf7f2] hover:bg-gold-600"
          >
            <Download className="h-3 w-3" /> PNG
          </a>
          <a
            href={qrImg(t.code, 1000)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full border hairline bg-ink-950 px-3 py-1.5 text-[11px] font-semibold text-sand-200 hover:bg-ink-800"
          >
            <Printer className="h-3 w-3" /> Print
          </a>
          <Link
            href={`/order/${t.code}`}
            target="_blank"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-300 underline"
          >
            Open <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-gold-400">
            {data.tableCount} Restaurant Tables (T1–T{data.tableCount}) · {data.roomCount} Guest Rooms (Floors 1–3)
          </p>
          <h1 className="mt-1 font-display text-3xl text-sand-50">
            QR Ordering — Code Management
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-sand-200">
            {data.totalCount} unique codes, each permanently bound to its table or room.
            URLs are built on the server — codes always point to production:
          </p>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3 py-1 font-mono text-xs text-gold-300">
            <Globe className="h-3 w-3" /> {data.baseUrl}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href="/api/portal/qr-pdf"
            className="inline-flex items-center gap-2 rounded-full bg-gold-500 px-5 py-2.5 text-xs font-semibold text-[#faf7f2] hover:bg-gold-600"
          >
            <FileDown className="h-4 w-4" /> Download All {data.totalCount} (PDF)
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full border hairline bg-ink-900 px-5 py-2.5 text-xs font-semibold text-sand-200 hover:bg-ink-800"
          >
            <Printer className="h-4 w-4" /> Print Visible
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {[
          { key: "all", label: `All ${data.totalCount} Codes` },
          { key: "restaurant", label: `Restaurant Tables (${data.tableCount})` },
          { key: "room", label: `Room Service (${data.roomCount})` },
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

      {visibleTables.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-gold-400">
            <UtensilsCrossed className="h-4 w-4" /> Restaurant Table QR Codes (DINE_IN)
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
            {visibleTables.map((t) => (
              <StandeeCard key={t.code} t={t} />
            ))}
          </div>
        </section>
      )}

      {visibleRooms.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-gold-400">
            <BedDouble className="h-4 w-4" /> Room Service QR Codes (ROOM_SERVICE)
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
            {visibleRooms.map((t) => (
              <StandeeCard key={t.code} t={t} />
            ))}
          </div>
        </section>
      )}

      <p className="text-[11px] leading-relaxed text-sand-300 print:hidden">
        QR administration is restricted to Owner &amp; Management. Each code encodes only
        its own ordering URL — guests never log in and can only reach their own
        table/room page. To change the encoded domain, set the{" "}
        <code className="rounded bg-ink-800 px-1 py-0.5">QR_BASE_URL</code> environment
        variable and redeploy.
      </p>
    </div>
  );
}
