import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  encodeSessionToken,
  findStaffByRoleOrPin,
  getSessionUserFromRequest,
  PORTAL_COOKIE_NAME,
  STAFF_ACCOUNTS,
} from "@/lib/portal-auth";

export async function GET(req: Request) {
  const user = await getSessionUserFromRequest(req);
  return NextResponse.json({
    user,
    // Roles + display names only — staff emails and PIN material are never exposed.
    availableRoles: STAFF_ACCOUNTS.map((s) => ({
      role: s.role,
      fullName: s.fullName,
    })),
  });
}

const LoginSchema = z.object({
  email: z.string().email().optional(),
  role: z.enum(["owner", "management", "reception", "kitchen", "housekeeping"]),
  // Exactly 4 numeric digits — enforced server-side, not just in the UI.
  // There is no PIN-less entry path.
  pin: z
    .string()
    .regex(/^\d{4}$/, "PIN must be exactly 4 digits."),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid login credentials." }, { status: 400 });
    }

    const staff = findStaffByRoleOrPin({
      email: parsed.data.email,
      role: parsed.data.role,
      pin: parsed.data.pin,
    });

    if (!staff) {
      return NextResponse.json(
        { error: "Incorrect staff email or PIN. Please try again." },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: staff.id,
      email: staff.email,
      fullName: staff.fullName,
      role: staff.role,
    };

    const token = encodeSessionToken(sessionUser);
    const jar = await cookies();
    jar.set(PORTAL_COOKIE_NAME, token, {
      httpOnly: true,
      // SameSite=None + Secure + Partitioned (CHIPS): maximizes the chance the
      // cookie survives embedded cross-site previews (Chrome-family). Where the
      // browser still blocks it, the returned sessionToken is carried via the
      // x-portal-session header instead — same signed payload, same validation.
      sameSite: "none",
      secure: true,
      partitioned: true,
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return NextResponse.json({ ok: true, user: sessionUser, sessionToken: token });
  } catch (err) {
    // Surface HOST CONFIGURATION errors distinctly so a missing env var is
    // diagnosable from the browser instead of a generic 500. Never leaks
    // secrets — only the fact that the variable is absent.
    if (err instanceof Error && err.message.includes("PORTAL_SESSION_SECRET")) {
      return NextResponse.json(
        {
          error:
            "Server configuration error: PORTAL_SESSION_SECRET is not set on the host. Add it in Vercel → Settings → Environment Variables (Production), then Redeploy.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: "Authentication failed." }, { status: 500 });
  }
}

export async function DELETE() {
  const jar = await cookies();
  // Clear with the EXACT attributes used at login (SameSite=None + Secure +
  // Partitioned) — a bare delete misses partitioned cookies in Chrome and the
  // session would survive logout. Empty value + maxAge 0 is the reliable form.
  jar.set(PORTAL_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "none",
    secure: true,
    partitioned: true,
    path: "/",
    maxAge: 0,
  });
  return NextResponse.json({ ok: true });
}
