import { cookies } from "next/headers";
import crypto from "crypto";
import type { StaffProfile, StaffRole } from "./pms-types";

export const PORTAL_COOKIE_NAME = "rukmani_portal_session";

const DEV_ONLY_SECRET = "rukmani-dev-only-session-secret-not-for-production";

/**
 * Session-signing secret — resolved lazily so `next build` never evaluates it.
 * Production REQUIRES PORTAL_SESSION_SECRET (see .env.example); the built-in
 * value is a development placeholder only and is never usable in production.
 */
function authSecret(): string {
  const secret =
    process.env.PORTAL_SESSION_SECRET ||
    (process.env.NODE_ENV === "production" ? "" : DEV_ONLY_SECRET);
  if (!secret) {
    throw new Error(
      "PORTAL_SESSION_SECRET must be set in production — see .env.example."
    );
  }
  return secret;
}

/** Staff sessions last one 12-hour shift; expiry is embedded in the signed payload. */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/* ──────────────────────────────────────────────────────────────────────────
 * PIN storage: scrypt hashes only. Plaintext PINs appear ONCE in the seed
 * table below (server-only file) and are hashed at module load — the hashes
 * are what live in STAFF_ACCOUNTS. PINs are never sent to the browser and
 * never returned by any API response.
 * ──────────────────────────────────────────────────────────────────────── */

const STAFF_SEED: Array<{
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  pin: string;
}> = [
  {
    id: "staff-owner-01",
    email: "owner@hotelrukmani.com",
    fullName: "Mahesh Kumar Saini",
    role: "owner",
    pin: "1111",
  },
  {
    id: "staff-management-01",
    email: "manager@hotelrukmani.com",
    fullName: "Hotel Manager — Operations",
    role: "management",
    pin: "4444",
  },
  {
    id: "staff-reception-01",
    email: "reception@hotelrukmani.com",
    fullName: "Front Desk — Reception",
    role: "reception",
    pin: "2222",
  },
  {
    id: "staff-kitchen-01",
    email: "kitchen@hotelrukmani.com",
    fullName: "Rukmani Restro Kitchen",
    role: "kitchen",
    pin: "3333",
  },
  {
    id: "staff-housekeeping-01",
    email: "housekeeping@hotelrukmani.com",
    fullName: "Housekeeping Team",
    role: "housekeeping",
    pin: "5555",
  },
];

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString("hex");
}

export const STAFF_ACCOUNTS: StaffProfile[] = STAFF_SEED.map((s) => {
  const pinSalt = crypto.randomBytes(16).toString("hex");
  return {
    id: s.id,
    email: s.email,
    fullName: s.fullName,
    role: s.role,
    isActive: true,
    pinSalt,
    pinHash: hashPin(s.pin, pinSalt),
  };
});

function verifyPin(pin: string, account: StaffProfile): boolean {
  const candidate = hashPin(pin.trim(), account.pinSalt);
  const a = Buffer.from(account.pinHash, "hex");
  const b = Buffer.from(candidate, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  /** Expiry timestamp (ms epoch) — signed inside the payload. */
  exp: number;
}

type SessionPayload = Omit<SessionUser, "exp">;

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", authSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function encodeSessionToken(user: SessionPayload): string {
  const withExpiry: SessionUser = { ...user, exp: Date.now() + SESSION_TTL_MS };
  const payloadB64 = Buffer.from(JSON.stringify(withExpiry), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeSessionToken(token?: string): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  const expected = signPayload(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as SessionUser;
    if (
      !parsed?.role ||
      !["owner", "management", "reception", "kitchen", "housekeeping"].includes(
        parsed.role
      )
    ) {
      return null;
    }
    // Expired session → treated as logged out (login screen re-appears).
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Reads the active staff session from cookies (null when absent/expired). */
export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const raw = jar.get(PORTAL_COOKIE_NAME)?.value;
  return decodeSessionToken(raw);
}

/**
 * Header carrying the signed session token when third-party cookies are
 * blocked (embedded iframe previews). The token is the SAME HMAC-signed,
 * expiring payload — only the transport differs. Server validation is
 * identical either way, so RBAC strength is unchanged.
 */
export const SESSION_HEADER = "x-portal-session";

/** Request-scoped session reader for Route Handlers: cookie first, then header. */
export async function getSessionUserFromRequest(
  req: Request
): Promise<SessionUser | null> {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${PORTAL_COOKIE_NAME}=([^;]+)`)
  );
  const fromCookie = decodeSessionToken(
    match?.[1] ? decodeURIComponent(match[1]) : undefined
  );
  if (fromCookie) return fromCookie;

  const bearer =
    req.headers.get(SESSION_HEADER) ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    undefined;
  return decodeSessionToken(bearer);
}

export function findStaffByRoleOrPin(opts: {
  role?: StaffRole;
  email?: string;
  pin?: string;
}): StaffProfile | null {
  // 1-click station entry (demo convenience — real session still issued by the server).
  if (opts.role && !opts.pin && !opts.email) {
    return STAFF_ACCOUNTS.find((s) => s.role === opts.role && s.isActive) ?? null;
  }
  return (
    STAFF_ACCOUNTS.find((s) => {
      if (!s.isActive) return false;
      const emailMatch = opts.email
        ? s.email.toLowerCase() === opts.email.trim().toLowerCase()
        : true;
      const roleMatch = opts.role ? s.role === opts.role : true;
      const pinMatch = opts.pin ? verifyPin(opts.pin, s) : false;
      return emailMatch && roleMatch && pinMatch;
    }) ?? null
  );
}
