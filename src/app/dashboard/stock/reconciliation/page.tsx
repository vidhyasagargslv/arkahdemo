import { redirect } from "next/navigation";

export default function StockReconciliationPage() {
  redirect("/dashboard/stock/inventory?tab=adjustments");
}
