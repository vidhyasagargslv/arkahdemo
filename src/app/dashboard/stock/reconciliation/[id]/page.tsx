import { redirect } from "next/navigation";

export default async function ReconciliationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/stock/inventory?tab=adjustments&adjustment=${encodeURIComponent(id)}`);
}
