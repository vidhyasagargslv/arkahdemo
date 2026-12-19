"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, ChevronDown, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListSearchInput } from "@/components/ui/list-search-input";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
import { useCrmStore } from "@/lib/crm-store";
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";
import {
  deriveSubmittedItemStatus,
  getSubmittedItemAllocatedQty,
  getSubmittedItemAllocationDetails,
  getSubmittedItemPendingQty,
  type ProcurementEditableRow,
} from "@/lib/procurement-engine";

interface PurchaseListRow {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  outstandingSoQty: number;
  availableStock: number;
  orderQty: string;
  supplier: string;
  plant: string;
  createdBy: string;
  customerExecutive: string;
  salesOrders?: { id: string; customerExecutive: string }[];
  sourceType: "Sales Order" | "Manual";
  createdAt: string;
  updatedAt: string;
}

interface SubmittedPurchaseRow extends PurchaseListRow {
  batchId: string;
  submittedAt: string;
}

const ITEM_AVAILABLE_STOCK: Record<string, number> = {
  "ITEM-001": 145,
  "ITEM-002": 98,
  "ITEM-003": 290,
};

function computeRequiredQty(row: Pick<PurchaseListRow, "outstandingSoQty" | "availableStock">): number {
  return Math.max(0, row.outstandingSoQty - row.availableStock);
}

const SUPPLIERS = [
  "Signify Innovations (Philips)",
  "Havells India Ltd",
  "Wipro Lighting",
  "Syska LED",
];

const INITIAL_PURCHASE_LIST: PurchaseListRow[] = [
  {
    id: "PL-001",
    itemId: "ITEM-001",
    itemCode: "871869967123",
    itemName: "LED Panel Light 18W",
    outstandingSoQty: 170,
    availableStock: 145,
    orderQty: "25",
    supplier: "Signify Innovations (Philips)",
    plant: "INH6",
    createdBy: "Sales Order",
    customerExecutive: "Vertex Hospitality Group · Siddharth Rao",
    salesOrders: [
      { id: "SO-002", customerExecutive: "Vertex Hospitality Group · Siddharth Rao" },
      { id: "SO-006", customerExecutive: "Apex Commercial Towers · Siddharth Rao" },
    ],
    sourceType: "Sales Order",
    createdAt: "02 Dec 2026, 10:15 AM",
    updatedAt: "02 Dec 2026, 10:15 AM",
  },
  {
    id: "PL-002",
    itemId: "ITEM-002",
    itemCode: "871869967456",
    itemName: "COB Spotlight 12W Warm White",
    outstandingSoQty: 110,
    availableStock: 98,
    orderQty: "15",
    supplier: "Signify Innovations (Philips)",
    plant: "INSB",
    createdBy: "Sales Order",
    customerExecutive: "Oberoi Residences · Vikram Desai",
    salesOrders: [
      { id: "SO-005", customerExecutive: "Oberoi Residences · Vikram Desai" },
    ],
    sourceType: "Sales Order",
    createdAt: "02 Dec 2026, 11:30 AM",
    updatedAt: "02 Dec 2026, 11:45 AM",
  },
  {
    id: "PL-003",
    itemId: "ITEM-003",
    itemCode: "ARK-STR-24V",
    itemName: "LED Strip 24V",
    outstandingSoQty: 0,
    availableStock: 290,
    orderQty: "50",
    supplier: "Wipro Lighting",
    plant: "Trade",
    createdBy: "Manual",
    customerExecutive: "—",
    sourceType: "Manual",
    createdAt: "02 Dec 2026, 12:10 PM",
    updatedAt: "02 Dec 2026, 12:10 PM",
  },
];

function formatNow() {
  return new Date().toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function CreatedByCell({
  createdBy,
  salesOrders,
}: {
  createdBy: string;
  salesOrders?: { id: string; customerExecutive: string }[];
}) {
  if (createdBy === "Sales Order" && salesOrders?.length) {
    return (
      <Popover>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-medium text-[#B91C1C] transition-colors hover:bg-[#FECACA] dark:border dark:border-[#e24c4c]/30 dark:bg-[#e24c4c]/15 dark:text-[#e24c4c]"
            />
          }
        >
          Sales Order
          <ChevronDown className="h-3 w-3" />
        </PopoverTrigger>
        <PopoverContent
          className="w-56 bg-white p-2.5 shadow-xl dark:bg-zinc-950"
          align="start"
        >
          <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
            Linked Sales Orders
          </p>
          <div className="space-y-1">
            {salesOrders.map((so) => (
              <Link
                key={so.id}
                href={`/dashboard/selling/sales-order/${so.id}`}
                className="flex items-center justify-between rounded px-2 py-1 text-xs font-medium hover:bg-foreground/5"
              >
                <span className="font-mono">{so.id}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    );
  }

  return <StatusBadge status={createdBy} tone="purple" compact />;
}

function RequiredByCell({
  salesOrders,
}: {
  salesOrders?: { id: string; customerExecutive: string }[];
}) {
  if (!salesOrders?.length) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-foreground hover:bg-foreground/5"
          />
        }
      >
        {salesOrders.length} tagged
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        className="w-72 bg-white p-2.5 shadow-xl dark:bg-zinc-950"
        align="start"
      >
        <p className="mb-1.5 text-[11px] font-semibold text-muted-foreground">
          Customer · Sales Executive
        </p>
        <div className="space-y-1">
          {salesOrders.map((so) => (
            <Link
              key={so.id}
              href={`/dashboard/selling/sales-order/${so.id}`}
              className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-foreground/5"
            >
              <span className="truncate">{so.customerExecutive}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function PurchaseListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("tab") === "list" ? "list" : "cart";
  const {
    items,
    stockByItem,
    editablePurchaseList,
    purchaseOrders,
    poAllocations,
    submittedPurchaseList,
    updateEditablePurchaseListRow,
    addManualPurchaseListRow,
    removeEditablePurchaseListRow,
    submitPurchaseListSelectionAction,
  } = useCrmStore();
  const rows = editablePurchaseList;
  const [selected, setSelected] = React.useState<string[]>([]);
  const selectedRef = React.useRef(selected);
  selectedRef.current = selected;
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("purchase-list-selection-change", {
        detail: { count: selected.length },
      })
    );
  }, [selected]);

  React.useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent("purchase-list-selection-change", {
          detail: { count: 0 },
        })
      );
    };
  }, []);

  const filteredSubmitted = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return submittedPurchaseList;
    return submittedPurchaseList.filter((r) =>
      [
        r.batchId,
        r.itemCode,
        r.itemName,
        r.supplier,
        r.plant,
        r.submittedAt,
        r.orderQty,
        r.createdBy,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [submittedPurchaseList, search]);

  React.useEffect(() => {
    function onSubmitPurchaseList() {
      const now = formatNow();
      const result = submitPurchaseListSelectionAction(
        selectedRef.current,
        now
      );
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setSelected([]);
      toast.success(
        `Submitted ${selectedRef.current.length} item(s) (${result.batchId}) to Purchase Queue.`
      );
    }

    window.addEventListener("submit-purchase-list", onSubmitPurchaseList);
    return () => {
      window.removeEventListener("submit-purchase-list", onSubmitPurchaseList);
    };
  }, [submitPurchaseListSelectionAction]);

  const filtered = rows;

  function updateRow(id: string, patch: Partial<ProcurementEditableRow>) {
    updateEditablePurchaseListRow(id, {
      ...patch,
      updatedAt: formatNow(),
    });
  }

  function handleAddManualRow() {
    addManualPurchaseListRow(formatNow());
    toast.success("Manual item row added to Purchase List.");
  }

  return (
    <>
    <div className="w-full space-y-5 lg:pr-56">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ListSearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search purchase list..."
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          const params = new URLSearchParams(searchParams.toString());
          if (value === "list") params.set("tab", "list");
          else params.delete("tab");
          const query = params.toString();
          router.push(`/dashboard/buying/purchase-list${query ? `?${query}` : ""}`, { scroll: false });
        }}
        className="w-full"
      >
        <TabsList variant="line">
          <TabsTrigger value="cart">Cart</TabsTrigger>
          <TabsTrigger value="list">Submissions</TabsTrigger>
        </TabsList>
        <TabsContent value="cart" className="mt-4">
      <div className="overflow-x-auto rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    filtered.length > 0 && selected.length === filtered.length
                  }
                  onCheckedChange={(checked) =>
                    setSelected(checked === true ? filtered.map((r) => r.id) : [])
                  }
                  aria-label="Select all purchase list items"
                />
              </TableHead>
              <TableHead className="w-32">Item Code</TableHead>
              <TableHead className="min-w-[200px]">Item Name</TableHead>
              <TableHead className="w-28 text-center">Shortage Qty</TableHead>
              <TableHead className="w-28 text-center">Requested Qty</TableHead>
              <TableHead className="w-32">Plant</TableHead>
              <TableHead className="w-32">Created By</TableHead>
              <TableHead className="min-w-[140px]">Required By</TableHead>
              <TableHead className="w-12 text-center" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={9}
                  className="pt-4 pb-0 text-center text-xs text-muted-foreground"
                >
                  <div className="flex items-center justify-center gap-3">
                    <span>No items in Purchase List.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddManualRow}
                      className="h-7 gap-1 px-2.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Item
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((row, idx) => (
                <TableRow
                  key={row.id}
                  className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                >
                  <TableCell>
                    <Checkbox
                      checked={selected.includes(row.id)}
                      onCheckedChange={(checked) =>
                        setSelected((prev) =>
                          checked === true
                            ? [...prev, row.id]
                            : prev.filter((id) => id !== row.id)
                        )
                      }
                      aria-label={`Select ${row.itemName || row.id}`}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.itemCode}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {row.sourceType === "Manual" && !row.itemId ? (
                      <ItemCombobox
                        value={row.itemId}
                        stockedOnly
                        onValueChange={(itemId) => {
                          const matched = items.find((i) => i.id === itemId);
                          updateRow(row.id, {
                            itemId,
                            itemCode: matched?.itemCode ?? "—",
                            itemName: matched?.itemName ?? "",
                            availableStock:
                              stockByItem[itemId] ??
                              ITEM_AVAILABLE_STOCK[itemId] ??
                              0,
                          });
                        }}
                        className="h-7 text-xs [&_input]:text-xs"
                      />
                    ) : (
                      row.itemName
                    )}
                  </TableCell>
                  <TableCell className="text-center text-xs font-semibold tabular-nums">
                    {(() => {
                      const requiredQty = row.requiredQty;
                      return (
                        <Popover>
                          <PopoverTrigger
                            render={
                              <button
                                type="button"
                                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-foreground/5 dark:hover:bg-white/10 ${
                                  requiredQty > 0
                                    ? "text-amber-700 dark:text-amber-400"
                                    : "text-muted-foreground"
                                }`}
                              />
                            }
                          >
                            {requiredQty}
                            <ChevronDown className="h-3 w-3" />
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-60 bg-white p-3 shadow-xl dark:bg-zinc-950"
                            align="center"
                          >
                            <p className="mb-2 text-xs font-semibold">
                              Shortage Qty Calculation
                            </p>
                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">
                                  Outstanding SO Qty
                                </span>
                                <span className="font-medium tabular-nums">
                                  {row.outstandingSoQty}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">
                                  Available Stock
                                </span>
                                <span className="font-medium tabular-nums">
                                  {row.availableStock}
                                </span>
                              </div>
                              <div className="flex items-center justify-between border-t border-border/50 pt-1.5 font-semibold">
                                <span>Shortage Qty</span>
                                <span className="tabular-nums">
                                  {requiredQty}
                                </span>
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      );
                    })()}
                  </TableCell>
                  <TableCell className="text-center">
                    <Input
                      type="number"
                      min={0}
                      value={row.orderQty}
                      onChange={(e) =>
                        updateRow(row.id, {
                          orderQty: e.target.value,
                          orderQtyManuallyEdited: true,
                        })
                      }
                      className="mx-auto h-7 w-20 text-right text-xs tabular-nums"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="text"
                      value={row.plant}
                      placeholder="Enter plant..."
                      onChange={(e) =>
                        updateRow(row.id, { plant: e.target.value })
                      }
                      className="h-7 w-28 text-xs"
                    />
                  </TableCell>
                  <TableCell>
                    <CreatedByCell
                      createdBy={row.createdBy}
                      salesOrders={row.salesOrders}
                    />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <RequiredByCell salesOrders={row.salesOrders} />
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="flex items-center justify-end gap-1">
                      {idx === filtered.length - 1 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label="Add manual item"
                          onClick={handleAddManualRow}
                          className={ADD_ROW_ICON_BUTTON_CLASS}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove item"
                        onClick={() => {
                          removeEditablePurchaseListRow(row.id);
                          setSelected((prev) =>
                            prev.filter((id) => id !== row.id)
                          );
                        }}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

        </TabsContent>
        <TabsContent value="list" className="mt-4">
        <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md lg:-mr-56">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="whitespace-nowrap py-2 w-24">ID</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-32">Item Code</TableHead>
                  <TableHead className="whitespace-nowrap py-2 min-w-36">Item Name</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-16 text-center">Shortage</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-16 text-center">Requested</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-16 text-center">Allocated</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-16 text-center">Pending</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-24">Plant</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-32">Created By</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-24">Required By</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-32">Submitted At</TableHead>
                  <TableHead className="whitespace-nowrap py-2 w-28">Item Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubmitted.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={12}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      No submitted items match the current filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSubmitted.map((row) => (
                  <TableRow
                    key={row.id}
                    className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                  >
                    <TableCell className="font-mono text-xs font-medium">
                      {row.batchId}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.itemCode}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {row.itemName}
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums">
                      {row.requiredQty}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {row.orderQty}
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums">
                      {(() => {
                        const allocated = getSubmittedItemAllocatedQty(
                          row.id,
                          poAllocations,
                          purchaseOrders,
                          true
                        );
                        const details = getSubmittedItemAllocationDetails(
                          row.id,
                          poAllocations,
                          purchaseOrders
                        );
                        if (details.length === 0) {
                          return (
                            <span className="text-muted-foreground">0</span>
                          );
                        }
                        return (
                          <Popover>
                            <PopoverTrigger
                              render={
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-blue-700 transition-colors hover:bg-foreground/5 dark:text-blue-400 dark:hover:bg-white/10"
                                />
                              }
                            >
                              {allocated}
                              <ChevronDown className="h-3 w-3" />
                            </PopoverTrigger>
                            <PopoverContent
                              className="w-72 bg-white p-3 shadow-xl dark:bg-zinc-950"
                              align="center"
                            >
                              <p className="mb-2 text-xs font-semibold">
                                PO Allocations & Draft Reservations
                              </p>
                              <div className="space-y-1.5 text-xs">
                                {details.map((d) => (
                                  <Link
                                    key={d.poId}
                                    href={`/dashboard/buying/purchase-order/${d.poId}`}
                                    className="flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-foreground/5"
                                  >
                                    <div className="min-w-0">
                                      <span className="font-mono font-medium">
                                        {d.poId}
                                      </span>
                                      <span className="ml-1.5 truncate text-muted-foreground">
                                        {d.supplier}
                                      </span>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <span className="font-semibold tabular-nums">
                                        {d.allocatedQty}
                                      </span>
                                      <Badge
                                        variant="secondary"
                                        className="text-[10px]"
                                      >
                                        {d.poStatus}
                                      </Badge>
                                    </div>
                                  </Link>
                                ))}
                              </div>
                            </PopoverContent>
                          </Popover>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {(() => {
                        const pending = getSubmittedItemPendingQty(
                          row,
                          poAllocations,
                          purchaseOrders
                        );
                        return (
                          <span
                            className={
                              pending > 0
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-muted-foreground"
                            }
                          >
                            {pending}
                          </span>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.plant || "—"}
                    </TableCell>
                    <TableCell>
                      <CreatedByCell
                        createdBy={row.createdBy}
                        salesOrders={row.salesOrders}
                      />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <RequiredByCell salesOrders={row.salesOrders} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {row.submittedAt}
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={deriveSubmittedItemStatus(
                          row,
                          purchaseOrders,
                          poAllocations
                        )}
                      />
                    </TableCell>
                  </TableRow>
                  ))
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
          href="/dashboard/buying/purchase-order"
          className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
        >
          <span>Purchase Order</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
        </Link>
        <Link
          href="/dashboard/buying/grn"
          className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
        >
          <span>GRN</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
        </Link>
      </nav>
    </aside>
    </>
  );
}
