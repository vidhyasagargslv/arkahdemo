"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, ChevronDown, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";

import { QueueQtyBreakdownCell } from "@/components/buying/queue-qty-breakdown-cell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ListSearchInput } from "@/components/ui/list-search-input";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore, type PurchaseOrderRecord } from "@/lib/crm-store";
import { formatDate } from "@/lib/format";
import { newDraftHref } from "@/lib/new-draft-href";
import type { PurchaseOrderRemark } from "@/lib/procurement-engine";

function getRemarksList(po: PurchaseOrderRecord): PurchaseOrderRemark[] {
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
}

function PoRemarksCell({
  po,
  onAddRemark,
}: {
  po: PurchaseOrderRecord;
  onAddRemark: (poId: string, text: string) => { error?: string };
}) {
  const [open, setOpen] = React.useState(false);
  const [followUpText, setFollowUpText] = React.useState("");
  const remarks = getRemarksList(po);
  const latest = remarks[remarks.length - 1];

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const res = onAddRemark(po.id, followUpText);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setFollowUpText("");
  }

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="-ml-1.5 inline-flex max-w-[340px] items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs text-foreground/85 hover:bg-foreground/5 dark:hover:bg-white/10"
            />
          }
        >
          <span className="truncate">
            {latest ? latest.text : "Add remark..."}
          </span>
          {remarks.length > 0 && (
            <Badge
              variant="secondary"
              className="shrink-0 px-1.5 py-0 text-[10px] tabular-nums"
            >
              {remarks.length}
            </Badge>
          )}
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        </PopoverTrigger>
        <PopoverContent
          className="w-96 bg-white p-3 shadow-xl dark:bg-zinc-950"
          align="end"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold">Remarks History ({po.id})</p>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {remarks.length} {remarks.length === 1 ? "entry" : "entries"}
            </span>
          </div>

          <div className="max-h-48 divide-y divide-border/50 overflow-y-auto pr-1 text-xs">
            {remarks.length === 0 ? (
              <p className="py-2 text-muted-foreground">
                No remarks recorded yet.
              </p>
            ) : (
              remarks.map((r) => (
                <div key={r.id} className="py-2 first:pt-0 last:pb-0">
                  <p className="whitespace-pre-wrap text-xs text-foreground">
                    {r.text}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{r.createdBy}</span>
                    <span className="tabular-nums">{r.createdAt}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="mt-3 space-y-2 border-t border-border/60 pt-2.5"
          >
            <Label className="text-[11px] font-medium text-muted-foreground">
              Add Remark
            </Label>
            <Textarea
              rows={3}
              value={followUpText}
              onChange={(e) => setFollowUpText(e.target.value)}
              placeholder="Write a dated remark..."
              className="min-h-[84px] border-border/60 bg-background/50 text-xs focus-visible:border-ring/60 focus-visible:ring-1"
            />
            <div className="flex justify-end">
              <Button variant="saveSubmit" type="submit" size="sm" className="h-7 gap-1 text-xs">
                <MessageSquarePlus className="h-3 w-3" />
                Save Remark
              </Button>
            </div>
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export default function PurchaseOrderPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") === "orders" ? "orders" : "queue";
  const {
    purchaseQueue,
    purchaseOrders,
    cancelPurchaseQueueItemsAction,
    addPurchaseOrderRemarkAction,
  } = useCrmStore();

  const [selectedKeys, setSelectedKeys] = React.useState<string[]>([]);
  const [poSearch, setPoSearch] = React.useState("");

  const filteredPos = React.useMemo(() => {
    const q = poSearch.trim().toLowerCase();
    if (!q) return purchaseOrders;
    return purchaseOrders.filter((po) => {
      const allRemarks = getRemarksList(po)
        .map((r) => r.text)
        .join(" ");
      return [
        po.id,
        po.refId,
        po.supplier,
        po.plant,
        po.status,
        po.date,
        allRemarks,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [purchaseOrders, poSearch]);

  function handleCancelSelectedQueueItems() {
    const res = cancelPurchaseQueueItemsAction(selectedKeys);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(
      `Cancelled ${res.cancelledCount} item(s) from Purchase Queue.`
    );
    setSelectedKeys([]);
  }

  const handleCancelQueueRef = React.useRef(handleCancelSelectedQueueItems);
  handleCancelQueueRef.current = handleCancelSelectedQueueItems;

  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("purchase-queue-selection-change", {
        detail: { count: selectedKeys.length },
      })
    );
  }, [selectedKeys]);

  React.useEffect(() => {
    function openNewPurchaseOrder() {
      if (selectedKeys.length === 0) {
        toast.error("Select at least one line item from the Purchase Queue.");
        return;
      }
      const params = new URLSearchParams();
      for (const { queueKey } of purchaseQueue) {
        if (selectedKeys.includes(queueKey)) params.append("queue", queueKey);
      }
      const query = params.toString();
      router.push(newDraftHref(`/dashboard/buying/purchase-order/new${query ? `?${query}` : ""}`));
    }

    window.addEventListener("open-new-purchase-order", openNewPurchaseOrder);
    return () => window.removeEventListener("open-new-purchase-order", openNewPurchaseOrder);
  }, [purchaseQueue, router, selectedKeys]);

  React.useEffect(() => {
    const onCancelQueue = () => handleCancelQueueRef.current();
    window.addEventListener("cancel-purchase-queue-items", onCancelQueue);
    return () => {
      window.removeEventListener("cancel-purchase-queue-items", onCancelQueue);
      window.dispatchEvent(
        new CustomEvent("purchase-queue-selection-change", {
          detail: { count: 0 },
        })
      );
    };
  }, []);

  return (
    <>
      <div className="w-full space-y-5 lg:pr-56">
        <ListSearchInput
          value={poSearch}
          onChange={(e) => setPoSearch(e.target.value)}
          placeholder="Search purchase orders..."
        />

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            const params = new URLSearchParams(searchParams.toString());
            if (value === "orders") params.set("tab", "orders");
            else params.delete("tab");
            const query = params.toString();
            router.push(`/dashboard/buying/purchase-order${query ? `?${query}` : ""}`, { scroll: false });
          }}
          className="w-full"
        >
          <TabsList variant="line">
            <TabsTrigger value="queue">Queue</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
          </TabsList>
          <TabsContent value="queue" className="mt-4">
            <div className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead className="w-10">
                        <Checkbox
                          checked={
                            purchaseQueue.length > 0 &&
                            selectedKeys.length === purchaseQueue.length
                          }
                          onCheckedChange={(checked) =>
                            setSelectedKeys(
                              checked === true
                                ? purchaseQueue.map((r) => r.queueKey)
                                : []
                            )
                          }
                          aria-label="Select all queue items"
                        />
                      </TableHead>
                      <TableHead className="w-36">Item Code</TableHead>
                      <TableHead className="min-w-[200px]">Item Name</TableHead>
                      <TableHead className="w-24 pr-8 text-right">Qty</TableHead>
                      <TableHead className="w-24">Plant</TableHead>
                      <TableHead className="w-36">Reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {purchaseQueue.length === 0 ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          colSpan={6}
                          className="py-6 text-center text-xs text-muted-foreground"
                        >
                          No pending items in Purchase Queue. Submit items from
                          Purchase List to queue them for PO creation.
                        </TableCell>
                      </TableRow>
                    ) : (
                      purchaseQueue.map((row) => (
                        <TableRow
                          key={row.queueKey}
                          className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                        >
                          <TableCell>
                            <Checkbox
                              checked={selectedKeys.includes(row.queueKey)}
                              onCheckedChange={(checked) =>
                                setSelectedKeys((prev) =>
                                  checked === true
                                    ? [...prev, row.queueKey]
                                    : prev.filter((k) => k !== row.queueKey)
                                )
                              }
                              aria-label={`Select ${row.itemName}`}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {row.itemCode}
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {row.itemName}
                          </TableCell>
                          <TableCell className="text-right">
                            <QueueQtyBreakdownCell
                              requiredQty={row.requiredQty}
                              orderQty={row.orderQty}
                              allocatedQty={row.allocatedQty}
                              reservedQty={row.reservedQty}
                              pendingQty={row.pendingQty}
                            />
                          </TableCell>
                          <TableCell className="text-xs">{row.plant}</TableCell>
                          <TableCell>
                            <Popover>
                              <PopoverTrigger
                                render={
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-primary hover:bg-foreground/5 dark:hover:bg-white/10"
                                  />
                                }
                              >
                                {row.submittedItems.length} PL
                                {row.salesOrders.length > 0
                                  ? ` · ${row.salesOrders.length} SO`
                                  : ""}
                                <ChevronDown className="h-3 w-3 text-muted-foreground" />
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-72 bg-white p-3 shadow-xl dark:bg-zinc-950"
                                align="end"
                              >
                                <p className="mb-1.5 text-xs font-semibold">
                                  Contributing References
                                </p>
                                <div className="space-y-2 text-xs">
                                  <div>
                                    <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                      Purchase Lists
                                    </p>
                                    <div className="space-y-1">
                                      {row.submittedItems.map((si) => (
                                        <div
                                          key={si.id}
                                          className="flex items-center justify-between"
                                        >
                                          <span className="font-mono font-medium">
                                            {si.batchId}
                                          </span>
                                          <span className="text-muted-foreground tabular-nums">
                                            Pending: {si.pendingQty} / {si.orderQty}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                  {row.salesOrders.length > 0 && (
                                    <div className="border-t border-border/50 pt-2">
                                      <p className="mb-1 text-[11px] font-medium text-muted-foreground">
                                        Sales Orders
                                      </p>
                                      <div className="space-y-1">
                                        {row.salesOrders.map((so) => (
                                          <Link
                                            key={so.id}
                                            href={`/dashboard/selling/sales-order/${so.id}`}
                                            className="flex items-center justify-between rounded px-1.5 py-0.5 hover:bg-foreground/5"
                                          >
                                            <span className="font-mono">
                                              {so.id}
                                            </span>
                                            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                                          </Link>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </PopoverContent>
                            </Popover>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
          <TabsContent value="orders" className="mt-4">
            <div className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead className="w-24">PO ID</TableHead>
                      <TableHead className="w-28">Date</TableHead>
                      <TableHead className="min-w-[170px]">Supplier</TableHead>
                      <TableHead className="w-16 text-center">Items</TableHead>
                      <TableHead className="w-24 text-right">Total Qty</TableHead>
                      <TableHead className="min-w-[280px]">Latest Remark</TableHead>
                      <TableHead className="w-32">Created By</TableHead>
                      <TableHead className="w-28">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPos.length === 0 ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          colSpan={8}
                          className="py-6 text-center text-xs text-muted-foreground"
                        >
                          No Purchase Orders created yet. Select items in the
                          Purchase Queue above and click + New PO.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPos.map((po) => {
                        const totalQty = po.items.reduce(
                          (sum, it) => sum + it.orderQty,
                          0
                        );
                        return (
                          <TableRow
                            key={po.id}
                            onClick={() =>
                              router.push(`/dashboard/buying/purchase-order/${po.id}`)
                            }
                            className="cursor-pointer border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                          >
                            <TableCell className="font-mono text-xs font-medium">
                              {po.id}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground tabular-nums">
                              {formatDate(po.date)}
                            </TableCell>
                            <TableCell className="text-xs font-medium">
                              {po.supplier}
                            </TableCell>
                            <TableCell className="text-center text-xs tabular-nums">
                              {po.items.length}
                            </TableCell>
                            <TableCell className="text-right text-xs font-medium tabular-nums">
                              {totalQty}
                            </TableCell>
                            <TableCell>
                              <PoRemarksCell
                                po={po}
                                onAddRemark={(poId, text) =>
                                  addPurchaseOrderRemarkAction(poId, text)
                                }
                              />
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {po.createdBy || "Purchase Manager"}
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={po.status} />
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
        </Tabs>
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
