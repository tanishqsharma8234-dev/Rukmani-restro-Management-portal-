import { redirect } from "next/navigation";

/** Canonical role route — Management dashboard lives at /portal (no duplicate page). */
export default function ManagementDashboardRoute() {
  redirect("/portal");
}
