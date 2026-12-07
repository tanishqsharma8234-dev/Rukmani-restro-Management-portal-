import { redirect } from "next/navigation";

/** Canonical role route — Owner dashboard lives at /portal (no duplicate page). */
export default function OwnerDashboardRoute() {
  redirect("/portal");
}
