import { redirect } from "next/navigation";

export default function NewReconciliationPage() {
  redirect("/dashboard/stock/inventory?tab=adjustments&adjustment=new");
}
