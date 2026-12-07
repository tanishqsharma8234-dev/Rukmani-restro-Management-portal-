"use client";

/**
 * Portal page template — remounts on every navigation inside the portal,
 * so each dashboard floats forward with a smooth fade + slide + subtle
 * scale (see .page-enter in globals.css). Client-side only: no reload.
 */
export default function PortalTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="page-enter">{children}</div>;
}
