"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListSearchInput } from "@/components/ui/list-search-input";
import { useCrmStore } from "@/lib/crm-store";
import { BUDGET_USERS } from "@/lib/budget-users";
import { formatCurrency, formatDate } from "@/lib/format";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export default function BudgetAllocationPage() {
  const { hydrated, budgetAllocations, expenses, salesOrders, quotations, enquiries, recordUserExpense, markSaleExpensePaid } = useCrmStore();
  const [activeTab, setActiveTab] = useState<"general" | "sale">("general");
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [assignee, setAssignee] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("");
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const activeBudgets = budgetAllocations.filter((budget) => budget.budgetUserId && budget.status === "Active");
  const cards = BUDGET_USERS.flatMap((user) => {
    const budget = activeBudgets.find((record) => record.budgetUserId === user.id);
    return budget ? [{ user, budget }] : [];
  });
  const userOptions = cards.map(({ user }) => user);
  const generalExpenses = expenses
    .filter((expense) => expense.status === "Active" && expense.budgetUserId)
    .sort((first, second) => second.date.localeCompare(first.date));
  const saleExpenses = expenses
    .filter((expense) => !expense.budgetUserId && (expense.salesOrderId || expense.quotationId || expense.enquiryId))
    .sort((first, second) => second.date.localeCompare(first.date));
  const isSaleTab = activeTab === "sale";
  const allocationEntries = budgetAllocations.flatMap((budget) => {
    if (!budget.budgetUserId) return [];
    return [
      {
        id: budget.id,
        date: budget.allocationDate,
        budgetUserId: budget.budgetUserId,
        category: "Budget Allocation",
        remarks: budget.remarks,
        amount: budget.revisions[0]?.previousAmount ?? budget.allocatedBudget,
      },
      ...budget.revisions.map((revision) => ({
        id: revision.id,
        date: revision.date,
        budgetUserId: budget.budgetUserId,
        category: "Budget Adjustment",
        remarks: revision.reason,
        amount: revision.newAmount - revision.previousAmount,
      })),
    ];
  });
  const saleLedger = saleExpenses.map((expense) => {
    const order = salesOrders.find((record) => record.id === expense.salesOrderId);
    const quotation = quotations.find((record) => record.id === (expense.quotationId || order?.quotationId));
    const enquiry = enquiries.find((record) => record.id === (expense.enquiryId || order?.enquiryId || quotation?.enquiryId));
    return {
      ...expense,
      reference: expense.salesOrderId || expense.quotationId || expense.enquiryId,
      saleExpense: {
        status: expense.status,
        paidOn: expense.paidOn,
        executive: order?.salesExecutive?.trim() || quotation?.salesExecutive?.trim() || enquiry?.salesExecutive?.trim(),
        customer: order?.partyName?.trim() || quotation?.partyName?.trim() || enquiry?.partyName?.trim(),
      },
    };
  });
  const outstandingByExecutive = new Map<string, number>();
  for (const { saleExpense, amount } of saleLedger) {
    if (saleExpense.status !== "Active") continue;
    const executive = saleExpense.executive || "Unassigned";
    const outstanding = outstandingByExecutive.get(executive) ?? 0;
    outstandingByExecutive.set(executive, outstanding + (saleExpense.paidOn ? 0 : amount));
  }
  const saleKpis = Array.from(outstandingByExecutive).sort(([first], [second]) => first.localeCompare(second));

  const ledger = isSaleTab
    ? saleLedger
    : [...allocationEntries, ...generalExpenses.map((expense) => ({ ...expense, amount: -expense.amount }))]
      .sort((first, second) => second.date.localeCompare(first.date))
      .map((entry) => ({
        ...entry,
        reference: BUDGET_USERS.find((user) => user.id === entry.budgetUserId)?.name ?? entry.budgetUserId,
        saleExpense: undefined,
      }));
  const query = search.trim().toLowerCase();
  const visibleCards = cards.filter(({ user }) => user.name.toLowerCase().includes(query));
  const visibleSaleKpis = saleKpis.filter(([executive]) => executive.toLowerCase().includes(query));
  const visibleLedger = ledger.filter((entry) =>
    [entry.id, entry.date, entry.reference, entry.category, entry.remarks,
      entry.saleExpense?.executive, entry.saleExpense?.customer]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(query)
  );

  useEffect(() => {
    function openExpenseForm() {
      setAssignee("");
      setAmount("");
      setDate(today());
      setCategory("");
      setRemarks("");
      setError("");
      setExpenseOpen(true);
      setActiveTab("general");
    }

    window.addEventListener("open-user-budget-expense", openExpenseForm);
    return () => window.removeEventListener("open-user-budget-expense", openExpenseForm);
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = recordUserExpense(assignee, { amount: Number(amount), date, category, remarks });
    if (result.error) {
      setError(result.error);
      return;
    }
    toast.success("Expense recorded.");
    setExpenseOpen(false);
  }

  function markPaid(expenseId: string) {
    const { error } = markSaleExpensePaid(expenseId);
    if (error) toast.error(error);
    else toast.success("Expense marked as paid.");
  }

  if (!hydrated) return null;

  return (
    <div className="space-y-6">
      <ListSearchInput
        placeholder="Search budgets and expenses..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="max-w-sm"
      />
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList variant="line">
          <TabsTrigger value="general">General Expenses</TabsTrigger>
          <TabsTrigger value="sale">Sale Expenses</TabsTrigger>
        </TabsList>
        <TabsContent value={activeTab} className="mt-3 space-y-4">
          <section aria-label={isSaleTab ? "Sale expense summary" : "Budget summary"} className="min-h-36 rounded-lg border border-border/60 bg-background/35 p-4">
            {isSaleTab ? (
              visibleSaleKpis.length > 0 ? (
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
                  {visibleSaleKpis.map(([executive, outstanding]) => (
                    <div key={executive} className="space-y-3">
                      <h2 className="text-sm font-semibold">{executive}</h2>
                      <dl className="tabular-nums">
                        <dt className="text-xs text-muted-foreground">Outstanding Expenses</dt>
                        <dd className="text-xl font-semibold">{formatCurrency(outstanding)}</dd>
                      </dl>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-muted-foreground">No sales expense KPIs found.</p>
            ) : visibleCards.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
                {visibleCards.map(({ user, budget }) => {
                  const spent = generalExpenses.reduce((sum, expense) =>
                    expense.budgetUserId === user.id ? sum + expense.amount : sum, 0);
                  const remaining = budget.allocatedBudget - spent;
                  return (
                    <div key={user.id} className="space-y-3">
                      <h2 className="text-sm font-semibold">{user.name}</h2>
                      <dl className="space-y-2 text-sm tabular-nums">
                        <div>
                          <dt className="text-xs text-muted-foreground">Allocated Budget</dt>
                          <dd className="text-xl font-semibold">{formatCurrency(budget.allocatedBudget)}</dd>
                        </div>
                        <div className="flex justify-between gap-2"><dt>Spent</dt><dd>{formatCurrency(spent)}</dd></div>
                        <div className="flex justify-between gap-2">
                          <dt>Remaining</dt>
                          <dd className={remaining < 0 ? "text-destructive" : undefined}>{formatCurrency(remaining)}</dd>
                        </div>
                      </dl>
                    </div>
                  );
                })}
              </div>
            ) : <p className="text-sm text-muted-foreground">No user budgets allocated yet.</p>}
          </section>
          {!isSaleTab && expenseOpen && (
            <section aria-labelledby="budget-form-title" className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-4">
              <h2 id="budget-form-title" className="text-sm font-semibold">
                Record Expense
              </h2>
              <form className="space-y-4" onSubmit={handleSubmit}>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="budget-user">User</Label>
                    <Select value={assignee} onValueChange={(value) => setAssignee(value ?? "")} items={userOptions.map(({ id, name }) => ({ value: id, label: name }))}>
                      <SelectTrigger id="budget-user" className="w-full"><SelectValue placeholder="Select user" /></SelectTrigger>
                      <SelectContent>
                        {userOptions.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="expense-date">Date</Label>
                    <Input id="expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="expense-category">Category</Label>
                    <Input id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="budget-amount">Amount (₹)</Label>
                    <Input id="budget-amount" type="number" step="0.01" min="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="expense-remarks">Remarks</Label>
                    <Input id="expense-remarks" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
                  </div>
                </div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)}>Cancel</Button>
                  <Button variant="saveSubmit" type="submit">Save Expense</Button>
                </div>
              </form>
            </section>
          )}
    
          <section className="space-y-2 rounded-lg border border-border/60 bg-background/35 p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>{isSaleTab ? "Reference" : "User"}</TableHead>
                  {isSaleTab && (
                    <>
                      <TableHead>Sales Executive</TableHead>
                      <TableHead>Customer</TableHead>
                    </>
                  )}
                  <TableHead>Category</TableHead>
                  <TableHead>Remarks</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  {isSaleTab && <TableHead>Payment Status</TableHead>}
                  {isSaleTab && <TableHead><span className="sr-only">Actions</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleLedger.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>{entry.id}</TableCell>
                    <TableCell>{formatDate(entry.date)}</TableCell>
                    <TableCell>{entry.reference}</TableCell>
                    {entry.saleExpense && (
                      <>
                        <TableCell>{entry.saleExpense.executive || "Unassigned"}</TableCell>
                        <TableCell>{entry.saleExpense.customer || "—"}</TableCell>
                      </>
                    )}
                    <TableCell>{entry.category}</TableCell>
                    <TableCell className="whitespace-normal">{entry.remarks || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{!isSaleTab && entry.amount > 0 ? "+" : ""}{formatCurrency(entry.amount)}</TableCell>
                    {entry.saleExpense && (
                      <>
                        <TableCell>
                          <StatusBadge status={entry.saleExpense.status === "Cancelled" ? "Cancelled" : entry.saleExpense.paidOn ? "Paid" : "Unpaid"} />
                        </TableCell>
                        <TableCell className="text-right">
                          {entry.saleExpense.status === "Active" && !entry.saleExpense.paidOn && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              aria-label={`Mark as paid: ${entry.id}`}
                              onClick={() => markPaid(entry.id)}
                            >
                              Mark as Paid
                            </Button>
                          )}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
                {visibleLedger.length === 0 && <TableRow><TableCell colSpan={isSaleTab ? 10 : 6} className="py-6 text-center text-muted-foreground">{query ? "No matching budget or expense entries." : isSaleTab ? "No sale expenses recorded." : "No budget or expense entries yet."}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </section>
        </TabsContent>
      </Tabs>

    </div>
  );
}
