/**
 * Canonical QR ordering targets — the SINGLE source of truth for what every
 * printed QR code encodes. Server-side only: QR URLs are always built here
 * from the table/room code, never trusted from the client, so a QR can never
 * accidentally point at the wrong table or a localhost/dev origin.
 *
 * Base URL resolution order:
 *   1. QR_BASE_URL env (explicit override, e.g. a future custom domain)
 *   2. NEXT_PUBLIC_APP_URL env
 *   3. The production Vercel domain (hard default — QR standees are printed
 *      for production; staff generate them from any environment safely)
 */

export const PRODUCTION_APP_URL =
  "https://rukmani-restro-management-portal.vercel.app";

export function qrBaseUrl(): string {
  return (
    process.env.QR_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    PRODUCTION_APP_URL
  ).replace(/\/+$/, "");
}

export interface QrTarget {
  /** Stable encoded code, e.g. T1 or R303 — permanent table/room binding. */
  code: string;
  label: string;
  type: "restaurant" | "room";
  roomNumber?: string;
}

export function qrUrlFor(code: string): string {
  return `${qrBaseUrl()}/order/${code.trim().toUpperCase()}`;
}

/** Full target list: 16 restaurant tables + one code per physical room. */
export function allQrTargets(roomNumbers: string[]): QrTarget[] {
  const tables: QrTarget[] = Array.from({ length: 16 }, (_, i) => ({
    code: `T${i + 1}`,
    label: `Table ${i + 1}`,
    type: "restaurant" as const,
  }));
  const rooms: QrTarget[] = roomNumbers.map((n) => ({
    code: `R${n}`,
    label: `Room ${n}`,
    type: "room" as const,
    roomNumber: n,
  }));
  return [...tables, ...rooms];
}
