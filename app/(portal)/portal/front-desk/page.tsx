import { redirect } from "next/navigation";

/** Canonical role route — the Front Desk dashboard lives at /portal/check-in. */
export default function FrontDeskDashboardRoute() {
  redirect("/portal/check-in");
}
