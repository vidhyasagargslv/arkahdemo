"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowUpRight, MessageSquarePlus, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { QueueQtyBreakdownCell } from "@/components/buying/queue-qty-breakdown-cell";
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
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import {
  useCrmStore,
  type PurchaseOrderLineItem,
  type PurchaseOrderRecord,
} from "@/lib/crm-store";
import {
  getSubmittedItemAllocatedQty,
  getSubmittedItemDraftReservedQty,
  getSubmittedItemPendingQty,
  type PurchaseOrderRemark,
} from "@/lib/procurement-engine";

function PurchaseOrderDetailContent({ po }: { po: PurchaseOrderRecord }) {
  const {
    poAllocations,
    purchaseQueue,
    purchaseOrders,
    submittedPurchaseList,
    suppliers,
    updatePurchaseOrder,
    addPurchaseOrderRemarkAction,
  } = useCrmStore();

  const [supplier, setSupplier] = React.useState(po.supplier);
  const [lineItems, setLineItems] = React.useState<PurchaseOrderLineItem[]>(
    po.items
  );
  const [followUpRemark, setFollowUpRemark] = React.useState("");

  const isLocked = po.status !== "Draft";
  const isCancelled = po.status === "Cancelled";
  function getQuantityBreakdown(line: PurchaseOrderLineItem) {
    const demand = submittedPurchaseList.filter((item) =>
      (line.itemId ? item.itemId === line.itemId : item.itemName === line.itemName) &&
      (item.plant || "—") === (line.plant || "—") &&
      (item.uom ?? "PCS") === (line.uom ?? "PCS")
    );
    if (!demand.length) return null;

    return demand.reduce((totals, item) => ({
      requiredQty: totals.requiredQty + (Number(item.requiredQty) || 0),
      orderQty: totals.orderQty + (Number(item.orderQty) || 0),
      allocatedQty: totals.allocatedQty + getSubmittedItemAllocatedQty(item.id, poAllocations, purchaseOrders, true),
      reservedQty: totals.reservedQty + getSubmittedItemDraftReservedQty(item.id, poAllocations, purchaseOrders),
      pendingQty: totals.pendingQty + getSubmittedItemPendingQty(item, poAllocations, purchaseOrders),
    }), { requiredQty: 0, orderQty: 0, allocatedQty: 0, reservedQty: 0, pendingQty: 0 });
  }
  const availableQueueItems = purchaseQueue.filter((row) =>
    row.pendingQty > 0 && !lineItems.some((line) =>
      line.itemId === row.itemId &&
      (line.plant || "—") === row.plant &&
      (line.uom || "PCS") === row.uom
    )
  );

  const remarksHistory: PurchaseOrderRemark[] = React.useMemo(() => {
    if (po.remarksHistory && po.remarksHistory.length > 0) {
      return po.remarksHistory;
    }
    if (po.notes?.trim()) {
      return [
        {
          id: `${po.id}-REM-1`,
          text: po.notes.trim(),
          createdAt: po.date,
          createdBy: po.createdBy ?? "Purchase Manager",
        },
      ];
    }
    return [];
  }, [po.remarksHistory, po.notes, po.id, po.date, po.createdBy]);

  function handleSave(nextStatus?: "Draft" | "Submitted" | "Cancelled") {
    if (!po) return;
    if (nextStatus === "Cancelled") {
      const res = updatePurchaseOrder(po.id, { status: "Cancelled" });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Cancelled Purchase Order ${po.id} and released allocations.`);
      return;
    }

    const validItems = lineItems.filter(
      (it) => it.itemName.trim() !== "" && it.orderQty > 0
    );
    if (
      nextStatus === "Submitted" &&
      (!supplier.trim() ||
        supplier === "Unassigned Supplier" ||
        validItems.length === 0)
    ) {
      toast.error("Please select a Supplier and at least one item with Qty > 0.");
      return;
    }

    const res = updatePurchaseOrder(po.id, {
      supplier,
      date: po.date,
      items: validItems,
      status: nextStatus ?? po.status,
    });
    if (res.error) {
      toast.error(res.error);
      return;
    }

    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    toast.success(
      nextStatus === "Submitted"
        ? `Submitted Purchase Order ${po.id}.`
        : `Updated Purchase Order ${po.id}.`
    );
  }

  const handleSaveRef = React.useRef(handleSave);
  handleSaveRef.current = handleSave;

  React.useEffect(() => {
    const onCancel = () => handleSaveRef.current("Cancelled");
    const onSave = () => handleSaveRef.current("Draft");
    const onSubmit = () => handleSaveRef.current("Submitted");
    window.addEventListener("cancel-detail-purchase-order", onCancel);
    window.addEventListener("save-detail-purchase-order", onSave);
    window.addEventListener("submit-detail-purchase-order", onSubmit);
    return () => {
      window.removeEventListener("cancel-detail-purchase-order", onCancel);
      window.removeEventListener("save-detail-purchase-order", onSave);
      window.removeEventListener("submit-detail-purchase-order", onSubmit);
    };
  }, []);

  function handleAddRemark(e: React.FormEvent) {
    e.preventDefault();
    if (!po) return;
    const res = addPurchaseOrderRemarkAction(po.id, followUpRemark);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setFollowUpRemark("");
  }

  const totalQty = lineItems.reduce((sum, it) => sum + it.orderQty, 0);

  return (
    <>
      <div className="w-full space-y-6 lg:pr-56">
        <fieldset
          disabled={isLocked}
          className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md disabled:opacity-90"
        >
          <div className="w-full max-w-md space-y-1.5">
            <Label className="text-xs">Supplier</Label>
            <Select
              value={supplier}
              onValueChange={(v) => {
                if (v) setSupplier(v);
              }}
              disabled={isLocked}
            >
              <SelectTrigger className="h-9 w-full text-xs">
                <SelectValue placeholder="Select supplier..." />
              </SelectTrigger>
              <SelectContent className="bg-white shadow-xl dark:bg-zinc-950">
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.name}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </fieldset>

        <div className="overflow-x-auto rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="w-36">Item Code</TableHead>
                <TableHead className="min-w-[200px]">Item Name</TableHead>
                <TableHead className="w-24">Plant</TableHead>
                {!isLocked && <TableHead className="w-24 pr-8 text-right">Qty</TableHead>}
                <TableHead className="w-28 text-right">PO Qty</TableHead>
                {!isLocked && <TableHead className="w-12 text-center" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lineItems.map((item) => {
                const breakdown = isLocked ? null : getQuantityBreakdown(item);
                return (
                <TableRow
                  key={item.lineId}
                  className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                >
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {item.itemCode}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {item.itemName}
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.plant || "—"}
                  </TableCell>
                  {!isLocked && (
                    <TableCell className="text-right">
                      {breakdown ? <QueueQtyBreakdownCell {...breakdown} /> : "—"}
                    </TableCell>
                  )}
                  <TableCell className="text-right">
                    <Input
                      type="number"
                      min={0}
                      disabled={isLocked}
                      value={item.orderQty}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setLineItems((prev) =>
                          prev.map((row) =>
                            row.lineId === item.lineId
                              ? { ...row, orderQty: val }
                              : row
                          )
                        );
                      }}
                      className="ml-auto h-7 w-24 text-right text-xs font-semibold tabular-nums"
                    />
                  </TableCell>
                  {!isLocked && (
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove item"
                        onClick={() =>
                          setLineItems((prev) =>
                            prev.filter((row) => row.lineId !== item.lineId)
                          )
                        }
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {!isLocked && (
            <div className="mt-4 max-w-md">
              <Select
                value=""
                onValueChange={(key) => {
                  const row = availableQueueItems.find((item) => item.queueKey === key);
                  if (!row) return;
                  setLineItems((previous) => [...previous, {
                    lineId: crypto.randomUUID(),
                    itemId: row.itemId,
                    itemCode: row.itemCode,
                    itemName: row.itemName,
                    uom: row.uom,
                    plant: row.plant,
                    requiredQty: row.requiredQty,
                    orderQty: row.pendingQty,
                    rate: 0,
                    discountPct: 0,
                    taxPct: 0,
                  }]);
                }}
              >
                <SelectTrigger className="w-full" aria-label="Add item from Purchase Queue">
                  <SelectValue placeholder="Add item from Purchase Queue..." />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false} align="start">
                  {availableQueueItems.length === 0 && (
                    <div className="px-3 py-2 text-sm text-muted-foreground">No items available</div>
                  )}
                  {availableQueueItems.map((row) => (
                    <SelectItem key={row.queueKey} value={row.queueKey}>
                      {row.itemName} · {row.plant} · {row.pendingQty}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="mt-3 flex items-center justify-end border-t border-border/50 pt-3 text-xs">
            <span className="text-muted-foreground">Total Quantity: </span>
            <span className="ml-2 text-sm font-semibold tabular-nums">
              {totalQty}
            </span>
          </div>
        </div>

        {/* Remarks History & Dated Follow-up Entry */}
        <div className="space-y-2.5 rounded-lg border border-border/60 bg-background/35 p-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold">Remarks History</h3>
            <Badge variant="secondary" className="text-[11px] tabular-nums">
              {remarksHistory.length}
            </Badge>
          </div>

          {remarksHistory.length > 0 && (
            <div className="divide-y divide-border/50">
              {remarksHistory.map((r) => (
                <div
                  key={r.id}
                  className="flex items-baseline justify-between gap-4 py-1.5 first:pt-0 last:pb-0"
                >
                  <p className="whitespace-pre-wrap text-xs text-foreground">
                    {r.text}
                  </p>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                    {r.createdBy} · {r.createdAt}
                  </span>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={handleAddRemark}
            className="flex items-center gap-2 border-t border-border/50 pt-2.5"
          >
            <Input
              id="po-followup-remark"
              value={followUpRemark}
              onChange={(e) => setFollowUpRemark(e.target.value)}
              placeholder="Write a dated remark..."
              className="h-8 border-border/60 bg-background/50 text-xs focus-visible:border-ring/60 focus-visible:ring-1"
            />
            <Button variant="saveSubmit"
              type="submit"
              size="sm"
              className="h-8 shrink-0 gap-1.5 text-xs"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Save
            </Button>
          </form>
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
        </nav>
      </aside>
    </>
  );
}

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { purchaseOrders, hydrated } = useCrmStore();
  const po = purchaseOrders.find((p) => p.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={po}>
      {(record) => <PurchaseOrderDetailContent po={record} />}
    </StoreRecordGate>
  );
}
