"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { QueueQtyBreakdownCell } from "@/components/buying/queue-qty-breakdown-cell";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore } from "@/lib/crm-store";
import type { PurchaseQueueRow } from "@/lib/procurement-engine";

interface DraftPoLine {
  queueKey: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  plant: string;
  requiredQty: number;
  orderQty: number;
  allocatedQty: number;
  reservedQty: number;
  pendingQty: number;
  poQty: string;
}

function toDraftLine(q: PurchaseQueueRow): DraftPoLine {
  return {
    queueKey: q.queueKey,
    itemId: q.itemId,
    itemCode: q.itemCode,
    itemName: q.itemName,
    uom: q.uom,
    plant: q.plant,
    requiredQty: q.requiredQty,
    orderQty: q.orderQty,
    allocatedQty: q.allocatedQty,
    reservedQty: q.reservedQty,
    pendingQty: q.pendingQty,
    poQty: String(q.pendingQty),
  };
}

function NewRecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { purchaseQueue, suppliers, createPurchaseOrderFromQueueAction } =
    useCrmStore();

  const [supplier, setSupplier] = React.useState(
    searchParams.get("supplierName") ?? ""
  );
  const [remarks, setRemarks] = React.useState("");
  const restoredSupplierDraftRef = React.useRef<string | null>(null);
  const [draftLines, setDraftLines] = React.useState<DraftPoLine[]>(() => {
    const selectedKeys = new Set(searchParams.getAll("queue"));
    return purchaseQueue.filter((row) => selectedKeys.has(row.queueKey)).map(toDraftLine);
  });
  const [addQueueKey, setAddQueueKey] = React.useState("");

  React.useEffect(() => {
    const token = searchParams.get("supplierDraft");
    if (!token || restoredSupplierDraftRef.current === token) return;
    restoredSupplierDraftRef.current = token;

    const storageKey = `purchase-order-supplier-return:${token}`;
    const rawDraft = window.sessionStorage.getItem(storageKey);
    if (rawDraft) {
      try {
        const draft = JSON.parse(rawDraft) as {
          supplier: string;
          remarks: string;
          draftLines: DraftPoLine[];
        };
        setSupplier(draft.supplier);
        setRemarks(draft.remarks);
        setDraftLines(draft.draftLines);
      } catch {
        toast.error("The Purchase Order draft could not be restored.");
      }
      window.sessionStorage.removeItem(storageKey);
    }

    const supplierId = searchParams.get("supplierId");
    const createdSupplier = suppliers.find((entry) => entry.id === supplierId);
    const supplierName = searchParams.get("supplierName");
    if (createdSupplier?.name || supplierName) {
      setSupplier(createdSupplier?.name ?? supplierName ?? "");
    }

  }, [searchParams, suppliers]);

  function openNewSupplier() {
    const token = crypto.randomUUID();
    window.sessionStorage.setItem(
      `purchase-order-supplier-return:${token}`,
      JSON.stringify({ supplier, remarks, draftLines })
    );
    const returnParams = new URLSearchParams(searchParams.toString());
    returnParams.delete("supplierId");
    returnParams.delete("supplierName");
    returnParams.set("supplierDraft", token);
    const returnTo = `/dashboard/buying/purchase-order/new?${returnParams.toString()}`;
    router.push(
      `/dashboard/buying/supplier/new?returnTo=${encodeURIComponent(returnTo)}`
    );
  }

  const availableToAdd = React.useMemo(() => {
    const used = new Set(draftLines.map((l) => l.queueKey));
    return purchaseQueue.filter((q) => !used.has(q.queueKey));
  }, [purchaseQueue, draftLines]);

  function handleAddQueueItem(queueKey: string) {
    const match = purchaseQueue.find((q) => q.queueKey === queueKey);
    if (!match) return;
    setDraftLines((prev) => [...prev, toDraftLine(match)]);
    setAddQueueKey("");
  }

  function handleSavePo(status: "Draft" | "Submitted") {
    if (!supplier.trim()) {
      toast.error("Please select a Supplier.");
      return;
    }
    if (draftLines.length === 0) {
      toast.error("Add at least one item from the Purchase Queue.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const result = createPurchaseOrderFromQueueAction({
      supplier,
      date: today,
      notes: remarks.trim() || undefined,
      createdBy: "Purchase Manager",
      status,
      lines: draftLines.map((l) => ({
        queueKey: l.queueKey,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        uom: l.uom,
        plant: l.plant,
        poQty: Math.max(0, Number(l.poQty) || 0),
        rate: 0,
        discountPct: 0,
        taxPct: 0,
      })),
    });

    if (result.error || !result.po) {
      toast.error(result.error ?? "Purchase Order could not be saved.");
      return;
    }

    toast.success(
      status === "Submitted"
        ? `Submitted Purchase Order ${result.po.id}.`
        : `Saved Draft Purchase Order ${result.po.id}.`
    );
    router.push(`/dashboard/buying/purchase-order/${result.po.id}`);
  }

  const handleSavePoRef = React.useRef(handleSavePo);
  handleSavePoRef.current = handleSavePo;

  React.useEffect(() => {
    const onSaveDraft = () => handleSavePoRef.current("Draft");
    const onSubmit = () => handleSavePoRef.current("Submitted");
    window.addEventListener("save-draft-purchase-order", onSaveDraft);
    window.addEventListener("submit-create-purchase-order", onSubmit);
    return () => {
      window.removeEventListener("save-draft-purchase-order", onSaveDraft);
      window.removeEventListener("submit-create-purchase-order", onSubmit);
    };
  }, []);

  return (
    <>
      <div className="w-full space-y-5 lg:pr-56">
        <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-5 backdrop-blur-md">
          {/* PO Header Field: Supplier */}
          <div className="w-full max-w-md space-y-1.5">
            <Label className="text-xs">
              Supplier <span className="text-destructive">*</span>
            </Label>
            <SearchableSelect
              options={suppliers.map((entry) => ({
                value: entry.name,
                label: entry.name,
              }))}
              value={supplier}
              onValueChange={setSupplier}
              placeholder="Select supplier..."
              searchPlaceholder="Search suppliers..."
              emptyText="No supplier"
              footerAction={{
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    Supplier
                  </span>
                ),
                onSelect: openNewSupplier,
              }}
            />
          </div>

          {/* PO Item Table */}
          <div className="overflow-x-auto rounded-md border border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-36">Item Code</TableHead>
                  <TableHead className="min-w-[200px]">Item Name</TableHead>
                  <TableHead className="w-24">Plant</TableHead>
                  <TableHead className="w-24 text-right">Qty</TableHead>
                  <TableHead className="w-28 text-right">PO Qty</TableHead>
                  <TableHead className="w-14 text-center" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {draftLines.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={6}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      No items selected yet. Pick items from the Purchase Queue
                      below.
                    </TableCell>
                  </TableRow>
                ) : (
                  draftLines.map((line) => (
                    <TableRow
                      key={line.queueKey}
                      className="border-border/60"
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {line.itemCode}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {line.itemName}
                      </TableCell>
                      <TableCell className="text-xs">{line.plant}</TableCell>
                      <TableCell className="text-right">
                        <QueueQtyBreakdownCell
                          requiredQty={line.requiredQty}
                          orderQty={line.orderQty}
                          allocatedQty={line.allocatedQty}
                          reservedQty={line.reservedQty}
                          pendingQty={line.pendingQty}
                        />
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min={0}
                          value={line.poQty}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const normalized =
                              raw === ""
                                ? ""
                                : String(Math.max(0, Number(raw) || 0));
                            setDraftLines((prev) =>
                              prev.map((it) =>
                                it.queueKey === line.queueKey
                                  ? { ...it, poQty: normalized }
                                  : it
                              )
                            );
                          }}
                          className="ml-auto h-7 w-24 text-right text-xs font-semibold tabular-nums"
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${line.itemName}`}
                          onClick={() =>
                            setDraftLines((prev) =>
                              prev.filter(
                                (it) => it.queueKey !== line.queueKey
                              )
                            )
                          }
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {availableToAdd.length > 0 && (
            <div className="flex max-w-md items-center gap-2">
              <Select
                value={addQueueKey}
                onValueChange={(v) => {
                  if (v) handleAddQueueItem(v);
                }}
              >
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Add item from Purchase Queue..." />
                </SelectTrigger>
                <SelectContent className="bg-white shadow-xl dark:bg-zinc-950">
                  {availableToAdd.map((q) => (
                    <SelectItem key={q.queueKey} value={q.queueKey}>
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <Plus className="h-3 w-3 text-muted-foreground" />
                        {q.itemName} ({q.plant} · Pending: {q.pendingQty})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Multiline Remarks */}
          <div className="space-y-1.5">
            <Label htmlFor="po-remarks" className="text-xs">
              Remarks
            </Label>
            <Textarea
              id="po-remarks"
              rows={4}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Enter order instructions, delivery notes or supplier remarks..."
              className="min-h-[104px] border-border/60 bg-background/50 text-xs focus-visible:border-ring/60 focus-visible:ring-1"
            />
          </div>
        </div>
      </div>

      <aside className="fixed right-6 top-20 z-20 hidden w-48 border-l border-border/60 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav className="flex flex-col gap-0.5">
          <Link
            href="/dashboard/buying/purchase-list"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Purchase List</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/grn"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>GRN</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/supplier"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Supplier</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
        </nav>
      </aside>
    </>
  );
}

export default function NewPurchaseOrderPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
