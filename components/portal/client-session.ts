"use client";

/**
 * Client-side session token store + fetch wrapper.
 *
 * Primary transport is the httpOnly SameSite=None; Secure; Partitioned cookie.
 * When a browser blocks third-party cookies inside the embedded preview iframe,
 * the signed session token (returned once by POST /api/portal/auth) is kept in
 * sessionStorage (per-tab, cleared on sign-out) and sent as a header instead.
 * Server-side validation is identical for both transports.
 */

const STORAGE_KEY = "rukmani_portal_token";

export function storePortalToken(token: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, token);
  } catch {
    /* storage unavailable — cookie path still works */
  }
}

export function getPortalToken(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearPortalToken() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** fetch() that attaches the session-token header when the cookie is unavailable. */
export async function portalFetch(input: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = getPortalToken();
  if (token && !headers.has("x-portal-session")) {
    headers.set("x-portal-session", token);
  }
  return fetch(input, { ...init, headers });
}
