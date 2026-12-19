"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { BUDGET_USERS } from "@/lib/budget-users";
import { useCrmStore } from "@/lib/crm-store";

function NewBudgetForm() {
  const router = useRouter();
  const { budgetAllocations, allocateUserBudget } = useCrmStore();
  const [assignee, setAssignee] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");

  function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const result = allocateUserBudget(assignee, Number(amount), date);
    if (result.error) {
      setError(result.error);
      return;
    }
    window.dispatchEvent(new CustomEvent("form-dirty-change", { detail: { dirty: false } }));
    toast.success("Budget saved.");
    router.push("/dashboard/overview/budget-allocation");
  }

  return (
    <form id="new-budget-form" onSubmit={saveBudget} className="grid max-w-2xl gap-4 rounded-lg border border-border/60 bg-background/35 p-5 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="budget-user">User</Label>
        <Select
          value={assignee}
          onValueChange={(value) => {
            setAssignee(value ?? "");
            const previous = budgetAllocations.find((budget) => budget.budgetUserId === value && budget.status === "Active");
            setAmount(previous ? String(previous.allocatedBudget) : "");
            setError("");
          }}
          items={BUDGET_USERS.map(({ id, name }) => ({ value: id, label: name }))}
        >
          <SelectTrigger id="budget-user" className="w-full"><SelectValue placeholder="Select user" /></SelectTrigger>
          <SelectContent>
            {BUDGET_USERS.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="budget-amount">Amount (₹)</Label>
        <Input id="budget-amount" type="number" step="0.01" min="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
      </div>
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
    </form>
  );
}

export default function NewBudgetPage() {
  return <StoreRouteDraftGate><NewBudgetForm /></StoreRouteDraftGate>;
}
