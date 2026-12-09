import { redirect } from "next/navigation";

/** Friendly alias: /order/table/7 → canonical /order/T7 */
export default async function TableAliasPage({
  params,
}: {
  params: Promise<{ n: string }>;
}) {
  const { n } = await params;
  const num = n.trim().replace(/[^0-9]/g, "");
  redirect(`/order/T${num}`);
}
