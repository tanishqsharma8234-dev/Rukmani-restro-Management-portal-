import PortalGate from "@/components/portal/PortalGate";

export const dynamic = "force-dynamic";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth gating happens client-side in PortalGate so the portal works both
  // with cookies (normal browsing) and with the header-carried session token
  // (embedded previews where third-party cookies are blocked). All data
  // access remains server-enforced by the /api/portal/* routes either way.
  return <PortalGate>{children}</PortalGate>;
}
