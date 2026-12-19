import { redirect } from "next/navigation";

export default function LegacyBudgetAllocationPage() {
  redirect("/dashboard/overview/budget-allocation");
}
