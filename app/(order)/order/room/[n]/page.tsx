import { redirect } from "next/navigation";

/** Friendly alias: /order/room/303 → canonical /order/R303 */
export default async function RoomAliasPage({
  params,
}: {
  params: Promise<{ n: string }>;
}) {
  const { n } = await params;
  const num = n.trim().replace(/[^0-9]/g, "");
  redirect(`/order/R${num}`);
}
