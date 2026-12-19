"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ChevronDown, Store, Warehouse } from "lucide-react";

import { RecordExpense } from "@/components/sales/record-expense";
import { RecordReturn } from "@/components/sales/record-return";
import { RecordTransaction } from "@/components/sales/record-transaction";
import type { SalesSlip } from "@/components/selling/sales-cart-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCrmStore, type FinalOrderRecord } from "@/lib/crm-store";
import {
  computeCustomerBalance,
  filterLifecycleRecords,
  getStandaloneSlipReturns,
} from "@/lib/sales-lifecycle-engine";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";

interface MaterialLedgerEntry {
  key: string;
  date: string;
  createdAt?: string;
  id: string;
  itemName: string;
  type: "DC" | "Sample" | "Material Return" | "Sales Return" | "Final Order";
  issued: { total: number; warehouse: number; store: number };
  returned: { total: number; warehouse: number; store: number };
  billed: number;
  net: number;
  balance: number;
  uom: string;
  excludeFromRunningBalance?: boolean;
}

interface BillingLedgerEntry {
  id: string;
  createdAt?: string;
  date: string;
  type: string;
  particulars: string;
  billed: number;
  moneyIn: number;
  moneyOut: number;
  adjustment: number;
  balance: number;
  isPending?: boolean;
}

interface ExpenseLedgerEntry {
  id: string;
  date: string;
  reference: string;
  category: string;
  particulars: string;
  amount: number;
  total: number;
  status: "Active" | "Cancelled";
  rawRemarks: string;
  paidOn?: string;
}

function compareEntryOrder(
  first: { createdAt?: string; date: string },
  second: { createdAt?: string; date: string }
) {
  if (first.createdAt && second.createdAt) {
    return first.createdAt.localeCompare(second.createdAt);
  }
  if (first.createdAt) return 1;
  if (second.createdAt) return -1;
  return first.date.localeCompare(second.date);
}

function recomputeBillingBalances(
  entries: BillingLedgerEntry[]
): BillingLedgerEntry[] {
  let running = 0;
  return entries.map((entry) => {
    if (entry.isPending) {
      return { ...entry, balance: 0 };
    }
    running =
      running +
      entry.billed -
      entry.moneyIn +
      entry.moneyOut -
      entry.adjustment;
    return { ...entry, balance: running };
  });
}

function FoIdCell({
  id,
  isFinalOrder,
  finalOrders,
}: {
  id: string;
  isFinalOrder: boolean;
  finalOrders: FinalOrderRecord[];
}) {
  const pathname = usePathname();
  if (!isFinalOrder) {
    return <span className="font-mono text-xs font-medium">{id}</span>;
  }

  const matchedFo = finalOrders.find((fo) => fo.id === id);
  const tallyInvoiceId = matchedFo?.tallyInvoiceId;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded px-0 py-0.5 font-mono text-xs font-medium text-primary transition-colors hover:bg-foreground/5 dark:hover:bg-white/10"
          />
        }
      >
        {id}
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        className="w-60 bg-white p-3 shadow-xl dark:bg-zinc-950"
        align="start"
      >
        <p className="mb-2 text-xs font-semibold">Tally Invoice Mapping</p>
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Final Order</span>
            <span className="font-mono font-medium">{id}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Tally Invoice ID</span>
            {tallyInvoiceId ? (
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {tallyInvoiceId}
              </span>
            ) : (
              <span className="text-muted-foreground">Not Mapped</span>
            )}
          </div>
          {matchedFo && (
            <Link
              href={{
                pathname: `/dashboard/selling/final-order/${matchedFo.id}`,
                query: { tab: "billing", returnTo: pathname },
              }}
              className="mt-1 flex items-center justify-between border-t border-border/50 pt-2 text-xs font-medium text-primary hover:underline"
            >
              <span>Open in Tally Mapper</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function LedgersTab({
  salesOrderId,
  quotationId,
  enquiryId,
  partyName,
  stage = "Sales Order",
}: {
  salesOrderId?: string;
  quotationId?: string;
  enquiryId?: string;
  partyName?: string;
  stage?: "Enquiry" | "Quotation" | "Sales Order" | "Final Order";
  slips?: SalesSlip[];
}) {
  const {
    facilities,
    items: storeItems,
    salesOrders,
    quotations,
    deliveryChallans,
    samples,
    finalOrders,
    financialTransactions,
    expenses,
    saveExpense,
    cancelExpense,
  } = useCrmStore();
  const [subTab, setSubTab] = React.useState<
    "materials" | "billing" | "expenses"
  >("materials");
  const [showRecordPayment, setShowRecordPayment] = React.useState(false);
  const [showRecordReturn, setShowRecordReturn] = React.useState(false);
  const [showRecordExpense, setShowRecordExpense] = React.useState(false);
  const [editingExpenseId, setEditingExpenseId] = React.useState<string | null>(null);
  const [editAmount, setEditAmount] = React.useState("");
  const [editRemarks, setEditRemarks] = React.useState("");

  React.useEffect(() => {
    const onOpenPayment = () => {
      const win = window as unknown as {
        __openRecordPaymentPending?: boolean;
        __openRecordExpensePending?: boolean;
      };
      if (win.__openRecordExpensePending) {
        win.__openRecordExpensePending = false;
        setSubTab("expenses");
        setShowRecordExpense(true);
        return;
      }
      win.__openRecordPaymentPending = false;
      setSubTab("billing");
      setShowRecordPayment(true);
    };
    {
      const win = window as unknown as {
        __openRecordPaymentPending?: boolean;
        __openRecordExpensePending?: boolean;
      };
      if (win.__openRecordPaymentPending || win.__openRecordExpensePending) {
        onOpenPayment();
      }
    }

    const onOpenMaterialReturn = () => {
      (
        window as unknown as { __openMaterialReturnPending?: boolean }
      ).__openMaterialReturnPending = false;
      setSubTab("materials");
      setShowRecordReturn(true);
    };
    if (
      (window as unknown as { __openMaterialReturnPending?: boolean })
        .__openMaterialReturnPending
    ) {
      onOpenMaterialReturn();
    }

    window.addEventListener("open-record-payment", onOpenPayment);
    window.addEventListener("open-material-return", onOpenMaterialReturn);
    return () => {
      window.removeEventListener("open-record-payment", onOpenPayment);
      window.removeEventListener("open-material-return", onOpenMaterialReturn);
    };
  }, []);

  const cycleScope = React.useMemo(() => {
    const quotationIds = new Set(
      enquiryId ? quotations.filter((quote) => quote.enquiryId === enquiryId).map((quote) => quote.id) : []
    );
    if (quotationId) quotationIds.add(quotationId);
    const salesOrderIds = new Set(
      salesOrders.filter((order) => order.quotationId && quotationIds.has(order.quotationId)).map((order) => order.id)
    );
    if (salesOrderId) salesOrderIds.add(salesOrderId);
    return { quotationIds, salesOrderIds };
  }, [enquiryId, quotationId, quotations, salesOrderId, salesOrders]);

  const scopedDcs = React.useMemo(
    () => deliveryChallans.filter((dc) => cycleScope.salesOrderIds.has(dc.salesOrderId)).reverse(),
    [cycleScope, deliveryChallans]
  );
  const scopedSamples = React.useMemo(
    () => samples.filter((sample) => Boolean(sample.salesOrderId && cycleScope.salesOrderIds.has(sample.salesOrderId))).reverse(),
    [cycleScope, samples]
  );
  const scopedFinalOrders = React.useMemo(
    () => finalOrders.filter((order) =>
      cycleScope.salesOrderIds.has(order.salesOrderId) || cycleScope.quotationIds.has(order.quotationId)
    ).reverse(),
    [cycleScope, finalOrders]
  );

  const materialEntries: MaterialLedgerEntry[] = React.useMemo(() => {
    const rawRows: (Omit<MaterialLedgerEntry, "net" | "balance"> & {
      itemId: string;
    })[] = [];

    for (const dc of scopedDcs) {
      dc.items.forEach((it, idx) => {
        const itemObj = storeItems.find((s) => s.id === it.itemId);
        rawRows.push({
          key: `${dc.id}-${it.itemId}-${idx}`,
          itemId: it.itemId,
          date: dc.date,
          createdAt: dc.createdAt,
          id: dc.id,
          itemName: itemObj?.itemName ?? it.itemId,
          type: "DC",
          issued: {
            total: it.qty,
            warehouse: it.warehouseQty,
            store: it.storeQty,
          },
          returned: {
            total: 0,
            warehouse: 0,
            store: 0,
          },
          billed: 0,
          uom: itemObj?.uom ?? "PCS",
        });
      });
    }

    for (const smp of scopedSamples) {
      smp.items.forEach((it, idx) => {
        const itemObj = storeItems.find((s) => s.id === it.itemId);
        rawRows.push({
          key: `${smp.id}-${it.itemId}-${idx}`,
          itemId: it.itemId,
          date: smp.issueDate,
          createdAt: smp.createdAt,
          id: smp.id,
          itemName: itemObj?.itemName ?? it.itemId,
          type: "Sample",
          issued: {
            total: it.qty,
            warehouse: it.warehouseQty,
            store: it.storeQty,
          },
          returned: {
            total: 0,
            warehouse: 0,
            store: 0,
          },
          billed: 0,
          uom: itemObj?.uom ?? "PCS",
        });
      });
    }

    for (const fo of scopedFinalOrders) {
      (fo.items ?? []).forEach((it, idx) => {
        const itemObj = storeItems.find((s) => s.id === it.itemId);
        if (it.nonStock || itemObj?.maintainStock === false) return;
        const warehouse = it.warehouseQty ?? 0;
        const store = it.storeQty ?? 0;
        rawRows.push({
          key: `${fo.id}-${it.itemId}-${idx}`,
          itemId: it.itemId,
          date: fo.date,
          createdAt: fo.createdAt,
          id: fo.id,
          itemName: it.itemName ?? itemObj?.itemName ?? it.itemId,
          type: "Final Order",
          issued: { total: warehouse + store, warehouse, store },
          returned: { total: 0, warehouse: 0, store: 0 },
          billed: it.qty,
          uom: it.uom ?? itemObj?.uom ?? "PCS",
        });
      });
    }

    for (const dc of scopedDcs) {
      for (const returnRecord of getStandaloneSlipReturns(dc)) {
        returnRecord.items.forEach((it, idx) => {
          const itemObj = storeItems.find((s) => s.id === it.itemId);
          rawRows.push({
            key: `${returnRecord.id}-${it.itemId}-${idx}`,
            itemId: it.itemId,
            date: returnRecord.date,
            createdAt: returnRecord.createdAt,
            id: returnRecord.id,
            itemName: itemObj?.itemName ?? it.itemId,
            type: returnRecord.type === "SR" ? "Sales Return" : "Material Return",
            issued: { total: 0, warehouse: 0, store: 0 },
            returned: {
              total: it.total,
              warehouse: it.warehouse,
              store: it.store,
            },
            billed: 0,
            uom: itemObj?.uom ?? "PCS",
          });
        });
      }
    }

    for (const smp of scopedSamples) {
      for (const returnRecord of getStandaloneSlipReturns(smp)) {
        returnRecord.items.forEach((it, idx) => {
          const itemObj = storeItems.find((s) => s.id === it.itemId);
          rawRows.push({
            key: `${returnRecord.id}-${it.itemId}-${idx}`,
            itemId: it.itemId,
            date: returnRecord.date,
            createdAt: returnRecord.createdAt,
            id: returnRecord.id,
            itemName: itemObj?.itemName ?? it.itemId,
            type: "Material Return",
            issued: { total: 0, warehouse: 0, store: 0 },
            returned: {
              total: it.total,
              warehouse: it.warehouse,
              store: it.store,
            },
            billed: 0,
            uom: itemObj?.uom ?? "PCS",
          });
        });
      }
    }

    for (const fo of scopedFinalOrders) {
      for (const returnRecord of fo.returns ?? []) {
        returnRecord.items.forEach((it, idx) => {
          const itemObj = storeItems.find((s) => s.id === it.itemId);
          const total = it.warehouseQty + it.storeQty;
          rawRows.push({
            key: `${returnRecord.id}-${it.itemId}-${idx}`,
            itemId: it.itemId,
            date: returnRecord.date,
            createdAt: returnRecord.createdAt,
            id: returnRecord.id,
            itemName: itemObj?.itemName ?? it.itemId,
            type: "Sales Return",
            issued: { total: 0, warehouse: 0, store: 0 },
            returned: {
              total,
              warehouse: it.warehouseQty,
              store: it.storeQty,
            },
            billed: 0,
            uom: itemObj?.uom ?? "PCS",
          });
        });
      }
    }

    const combinedRows = new Map<string, (typeof rawRows)[number]>();
    const rows = rawRows.filter((row) => {
      if (storeItems.find((item) => item.id === row.itemId)?.maintainStock === false) return false;
      if (row.type !== "Material Return" && row.type !== "Final Order") return true;
      const key = `${row.type}:${row.id}:${row.itemId}`;
      const existing = combinedRows.get(key);
      if (!existing) {
        combinedRows.set(key, row);
        return true;
      }
      existing.billed += row.billed;
      existing.issued.total += row.issued.total;
      existing.issued.warehouse += row.issued.warehouse;
      existing.issued.store += row.issued.store;
      existing.returned.total += row.returned.total;
      existing.returned.warehouse += row.returned.warehouse;
      existing.returned.store += row.returned.store;
      return false;
    });
    rows.sort(compareEntryOrder);

    // Calculate running net and unbilled independently per Item Master ID
    const netByItem: Record<string, number> = {};
    const balanceByItem: Record<string, number> = {};
    return rows.map((row) => {
      const key = row.itemId;
      if (!row.excludeFromRunningBalance) {
        netByItem[key] =
          (netByItem[key] ?? 0) + row.issued.total - row.returned.total;
        balanceByItem[key] =
          (balanceByItem[key] ?? 0) +
          row.issued.total -
          (row.type === "Material Return" ? row.returned.total : 0) -
          row.billed;
      }
      return {
        ...row,
        net: row.excludeFromRunningBalance
          ? 0
          : netByItem[key] ?? 0,
        balance: row.excludeFromRunningBalance
          ? 0
          : Math.max(0, balanceByItem[key] ?? 0),
      };
    });
  }, [scopedDcs, scopedFinalOrders, scopedSamples, storeItems]);

  const availableReturnItems = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const dc of scopedDcs) {
      for (const it of [...dc.items, ...(dc.services ?? []).flatMap((service) => service.accessories)]) {
        const itemObj = storeItems.find((s) => s.id === it.itemId);
        const name = itemObj?.itemName ?? it.itemId;
        if (!seen.has(name)) seen.set(name, itemObj?.uom ?? "PCS");
      }
    }
    for (const smp of scopedSamples) {
      for (const it of [...smp.items, ...(smp.services ?? []).flatMap((service) => service.accessories)]) {
        const itemObj = storeItems.find((s) => s.id === it.itemId);
        const name = itemObj?.itemName ?? it.itemId;
        if (!seen.has(name)) seen.set(name, itemObj?.uom ?? "PCS");
      }
    }
    return Array.from(seen.entries()).map(([name, uom]) => ({ name, uom }));
  }, [scopedDcs, scopedSamples, storeItems]);

  const scopedTransactions = React.useMemo(
    () =>
      filterLifecycleRecords(financialTransactions, {
        salesOrderId,
        quotationId,
        enquiryId,
      }),
    [enquiryId, financialTransactions, quotationId, salesOrderId]
  );

  const billingEntries: BillingLedgerEntry[] = React.useMemo(() => {
    const raw: BillingLedgerEntry[] = [];
    for (const fo of scopedFinalOrders) {
      const amount = fo.totalAmount ?? 0;
      const slipIds = [...(fo.dcIds ?? []), ...(fo.sampleIds ?? [])];
      const billedSlipIds = [
        ...(fo.regularSlip?.id ? [fo.regularSlip.id] : []),
        ...slipIds,
      ];
      const particulars = billedSlipIds.length
        ? `Final Order from ${billedSlipIds.join(", ")}${fo.salesOrderId ? ` of ${fo.salesOrderId}` : ""}`
        : `Final Order for ${fo.salesOrderId}`;
      if (amount <= 0 && (!fo.items || fo.items.length === 0)) continue;
      raw.push({
        id: fo.id,
        createdAt: fo.createdAt,
        date: fo.date,
        type: "Final Order",
        particulars,
        billed: amount,
        moneyIn: 0,
        moneyOut: 0,
        adjustment: 0,
        balance: 0,
      });
    }
    for (const tx of [...scopedTransactions].reverse()) {
      const isPending = tx.status === "Pending";
      const remarks = tx.type === "Credit Note"
        ? tx.remarks?.replace(/^(Pending Credit Note for SR-\d+) against (?:FO|DC|SMP)-\d+$/, "$1")
        : tx.remarks;
      const description = remarks || `${tx.type} (${tx.mode || "Recorded"})`;
      const particulars = tx.reference && !description.includes(tx.reference)
        ? `${description} · ${tx.reference}`
        : description;
      raw.push({
        id: tx.id,
        createdAt: tx.createdAt,
        date: tx.date,
        type: tx.type === "Payment" ? "Received" : tx.type,
        particulars,
        billed: tx.type === "Debit Note" ? tx.amount : 0,
        moneyIn: tx.type === "Payment" ? tx.amount : 0,
        moneyOut: tx.type === "Refund" ? tx.amount : 0,
        adjustment: tx.type === "Credit Note" ? tx.amount : 0,
        balance: 0,
        isPending,
      });
    }
    raw.sort(compareEntryOrder);
    return recomputeBillingBalances(raw);
  }, [scopedFinalOrders, scopedTransactions]);

  const totalBilled = React.useMemo(
    () =>
      scopedFinalOrders.reduce((sum, fo) => sum + (fo.totalAmount ?? 0), 0),
    [scopedFinalOrders]
  );

  const { balance: netBalance } = React.useMemo(
    () => computeCustomerBalance(totalBilled, scopedTransactions),
    [scopedTransactions, totalBilled]
  );

  const scopedExpenses = React.useMemo(
    () =>
      filterLifecycleRecords(expenses, {
        salesOrderId,
        quotationId,
        enquiryId,
      }),
    [enquiryId, expenses, quotationId, salesOrderId]
  );

  const expenseEntries: ExpenseLedgerEntry[] = React.useMemo(() => {
    let running = 0;
    return [...scopedExpenses].reverse().map((exp) => {
      if (exp.status === "Active") {
        running += exp.amount;
      }
      return {
        id: exp.id,
        date: exp.date,
        reference: exp.id,
        category: exp.category,
        particulars: exp.remarks
          ? `${exp.category} — ${exp.remarks}`
          : exp.category,
        amount: exp.amount,
        total: running,
        status: exp.status,
        rawRemarks: exp.remarks,
        paidOn: exp.paidOn,
      };
    });
  }, [scopedExpenses]);

  return (
    <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Ledgers</h3>
          <p className="text-xs text-muted-foreground">
            {partyName
              ? `Quantity and consolidated billing & payment ledgers for ${partyName}`
              : "Quantity and consolidated billing & payment ledgers"}
          </p>
        </div>
        <Badge variant="secondary" className="text-xs tabular-nums">
          Net Balance: {formatCurrency(netBalance)}
        </Badge>
      </div>

      <Tabs
        value={subTab}
        onValueChange={(v) =>
          setSubTab(v as "materials" | "billing" | "expenses")
        }
        className="w-full"
      >
        <TabsList variant="line">
          <TabsTrigger value="materials">Quantity</TabsTrigger>
          <TabsTrigger value="billing">Billing & Payments</TabsTrigger>
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
        </TabsList>

        <TabsContent value="materials" keepMounted className="mt-3 space-y-4">
          {showRecordReturn && (
            <RecordReturn
              stage={stage}
              salesOrderId={salesOrderId}
              partyName={partyName}
              availableItems={availableReturnItems}
              onClose={() => setShowRecordReturn(false)}
            />
          )}
          <div className="overflow-x-auto rounded-md border border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="w-32">ID</TableHead>
                  <TableHead className="min-w-[180px]">Item Name</TableHead>
                  <TableHead className="w-32">Type</TableHead>
                  <TableHead className="w-24 text-center">Issued</TableHead>
                  <TableHead className="w-24 text-center">Returned</TableHead>
                  <TableHead className="w-24 text-right">Billed</TableHead>
                  <TableHead className="w-24 text-right">Net</TableHead>
                  <TableHead className="w-24 text-right">Unbilled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materialEntries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No material movements recorded yet. Issue a DC or Sample
                      Slip to see entries here.
                    </TableCell>
                  </TableRow>
                ) : (
                  materialEntries.map((entry) => (
                    <TableRow
                      key={entry.key}
                      className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                    >
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(entry.date)}
                      </TableCell>
                      <TableCell>
                        <FoIdCell
                          id={entry.id}
                          isFinalOrder={entry.type === "Final Order"}
                          finalOrders={finalOrders}
                        />
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {entry.itemName}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[11px]">
                          {entry.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-xs tabular-nums">
                        {entry.issued.total > 0 ? (
                          <Popover>
                            <PopoverTrigger
                              render={
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-md bg-[#DBEAFE] px-2 py-0.5 font-semibold text-[#1D4ED8] transition-colors hover:bg-[#BFDBFE] dark:bg-[#3b82f6]/15 dark:text-[#60a5fa]"
                                />
                              }
                            >
                              {entry.issued.total}
                              <ChevronDown className="h-3 w-3" />
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-56 bg-white p-3 shadow-xl dark:bg-zinc-950"
                              align="center"
                            >
                              <p className="mb-2 text-xs font-semibold">
                                Issued Breakup
                              </p>
                              <div className="space-y-1.5 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
                                    {facilities.Warehouse.name}
                                  </span>
                                  <span className="font-medium tabular-nums">
                                    {entry.issued.warehouse} {entry.uom}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                    {facilities.Store.name}
                                  </span>
                                  <span className="font-medium tabular-nums">
                                    {entry.issued.store} {entry.uom}
                                  </span>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-center text-xs tabular-nums">
                        {entry.returned.total > 0 ? (
                          <Popover>
                            <PopoverTrigger
                              render={
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-md bg-[#FFF4E5] px-2 py-0.5 font-semibold text-[#B54708] transition-colors hover:bg-[#FDE68A] dark:bg-[#f59e0b]/15 dark:text-[#fbbf24]"
                                />
                              }
                            >
                              {entry.returned.total}
                              <ChevronDown className="h-3 w-3" />
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-56 bg-white p-3 shadow-xl dark:bg-zinc-950"
                              align="center"
                            >
                              <p className="mb-2 text-xs font-semibold">
                                Returned Breakup
                              </p>
                              <div className="space-y-1.5 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
                                    {facilities.Warehouse.name}
                                  </span>
                                  <span className="font-medium tabular-nums">
                                    {entry.returned.warehouse} {entry.uom}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between">
                                  <span className="flex items-center gap-1.5">
                                    <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                    {facilities.Store.name}
                                  </span>
                                  <span className="font-medium tabular-nums">
                                    {entry.returned.store} {entry.uom}
                                  </span>
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {entry.billed > 0 ? entry.billed : "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {entry.net}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {entry.balance}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="billing" keepMounted className="mt-3 space-y-4">
          {showRecordPayment && (
            <RecordTransaction
              stage={stage}
              salesOrderId={salesOrderId}
              quotationId={quotationId}
              enquiryId={enquiryId}
              partyName={partyName}
              onClose={() => setShowRecordPayment(false)}
            />
          )}
          <div className="overflow-x-auto rounded-md border border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="w-28">ID</TableHead>
                  <TableHead className="w-32">Type</TableHead>
                  <TableHead className="min-w-[200px]">Particulars</TableHead>
                  <TableHead className="w-28 text-right">Billed</TableHead>
                  <TableHead className="w-28 text-right">Money In</TableHead>
                  <TableHead className="w-28 text-right">Money Out</TableHead>
                  <TableHead className="w-28 text-right">Adjustments</TableHead>
                  <TableHead className="w-28 text-right">Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billingEntries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No billing or payment entries recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  billingEntries.map((entry) => (
                    <TableRow
                      key={entry.id}
                      className={
                        entry.isPending
                          ? "border-border/60 text-red-600 hover:bg-foreground/[0.02] dark:text-red-400 dark:hover:bg-white/[0.02]"
                          : "border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                      }
                    >
                      <TableCell
                        className={
                          entry.isPending
                            ? "text-xs tabular-nums"
                            : "text-xs text-muted-foreground tabular-nums"
                        }
                      >
                        {formatDate(entry.date)}
                      </TableCell>
                      <TableCell>
                        <FoIdCell
                          id={entry.id}
                          isFinalOrder={entry.type === "Final Order"}
                          finalOrders={finalOrders}
                        />
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={
                            entry.isPending
                              ? "text-[11px] text-red-600 dark:text-red-400"
                              : "text-[11px]"
                          }
                        >
                          {entry.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-normal text-xs">{entry.particulars}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {entry.billed > 0
                          ? formatCurrency(entry.billed)
                          : "—"}
                      </TableCell>
                      <TableCell
                        className={
                          entry.isPending
                            ? "text-right text-xs tabular-nums"
                            : "text-right text-xs text-emerald-700 tabular-nums dark:text-emerald-400"
                        }
                      >
                        {entry.moneyIn > 0
                          ? formatCurrency(entry.moneyIn)
                          : "—"}
                      </TableCell>
                      <TableCell
                        className={
                          entry.isPending
                            ? "text-right text-xs tabular-nums"
                            : "text-right text-xs text-destructive tabular-nums"
                        }
                      >
                        {entry.moneyOut > 0
                          ? formatCurrency(entry.moneyOut)
                          : "—"}
                      </TableCell>
                      <TableCell
                        className={
                          entry.isPending
                            ? "text-right text-xs tabular-nums"
                            : "text-right text-xs text-amber-700 tabular-nums dark:text-amber-400"
                        }
                      >
                        {entry.adjustment > 0
                          ? `−${formatCurrency(entry.adjustment)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {entry.isPending
                          ? "—"
                          : formatCurrency(entry.balance)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="expenses" keepMounted className="mt-3 space-y-4">
          {showRecordExpense && (
            <RecordExpense
              stage={stage}
              salesOrderId={salesOrderId}
              quotationId={quotationId}
              enquiryId={enquiryId}
              onClose={() => setShowRecordExpense(false)}
            />
          )}
          <div className="overflow-x-auto rounded-md border border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="w-28">ID</TableHead>
                  <TableHead className="w-32">Category</TableHead>
                  <TableHead className="min-w-[200px]">Particulars</TableHead>
                  <TableHead className="w-28 text-right">Amount</TableHead>
                  <TableHead className="w-28 text-right">Total</TableHead>
                  <TableHead className="w-32 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenseEntries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-xs text-muted-foreground"
                    >
                      No expenses recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  expenseEntries.map((entry) => {
                    const isEditing = editingExpenseId === entry.id;
                    const isCancelled = entry.status === "Cancelled";
                    return (
                      <TableRow
                        key={entry.id}
                        className={`border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02] ${
                          isCancelled ? "opacity-55" : ""
                        }`}
                      >
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(entry.date)}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-medium">
                          {entry.reference}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-[11px]">
                            {entry.category}
                          </Badge>
                          {isCancelled && (
                            <Badge variant="outline" className="ml-1 text-[10px] text-destructive">
                              Cancelled
                            </Badge>
                          )}
                          {!isCancelled && entry.paidOn && (
                            <Badge variant="outline" className="ml-1 text-[10px]">Paid</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          {isEditing ? (
                            <Input
                              value={editRemarks}
                              onChange={(e) => setEditRemarks(e.target.value)}
                              className="h-7 text-xs"
                              aria-label="Edit expense remarks"
                            />
                          ) : (
                            entry.particulars
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs text-destructive tabular-nums">
                          {isEditing ? (
                            <Input
                              type="number"
                              min={1}
                              value={editAmount}
                              onChange={(e) => setEditAmount(e.target.value)}
                              className="ml-auto h-7 w-24 text-right text-xs tabular-nums"
                              aria-label="Edit expense amount"
                            />
                          ) : (
                            formatCurrency(entry.amount)
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {formatCurrency(entry.total)}
                        </TableCell>
                        <TableCell className="text-right">
                          {!isCancelled && (
                            <div className="flex justify-end gap-1">
                              {isEditing ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="saveSubmit"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => {
                                      const num = Number(editAmount);
                                      if (Number.isFinite(num) && num > 0) {
                                        saveExpense({
                                          id: entry.id,
                                          salesOrderId: salesOrderId ?? "",
                                          quotationId,
                                          enquiryId,
                                          date: entry.date,
                                          category: entry.category,
                                          amount: num,
                                          remarks: editRemarks,
                                        });
                                        setEditingExpenseId(null);
                                      }
                                    }}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => setEditingExpenseId(null)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={() => {
                                      setEditingExpenseId(entry.id);
                                      setEditAmount(String(entry.amount));
                                      setEditRemarks(entry.rawRemarks);
                                    }}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px] text-destructive"
                                    onClick={() => cancelExpense(entry.id)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
