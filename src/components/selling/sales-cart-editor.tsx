"use client";

import { SavedAccessoriesPopover, AccessoryStockPopover, aggregateStockDemand, type AccessoryQuantities } from "./accessory-popovers";
import type { Item } from "@/lib/items-data";
import { validateUomQuantity, hasUnbilledServices, type SlipServiceItem, type SlipBillingSelection, type FinalOrderLineItem, type SalesOrderLineItem } from "@/lib/sales-lifecycle-engine";
import { getQuotationSalesOrderItems, quotationAccessoryQuantities } from "@/lib/quotations-data";
import * as React from "react";
import { ChevronDown, ChevronRight, FileText, Plus, Store, Warehouse, X } from "lucide-react";
import { toast } from "sonner";

import { SlipCreationDialog } from "./slip-creation-dialog";
import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
import { formatCurrency } from "@/lib/format";
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";
import { useCrmStore } from "@/lib/crm-store";
import {
  computeCustomerBalance,
  filterLifecycleRecords,
} from "@/lib/sales-lifecycle-engine";
import {
  TransactionCart,
  type TransactionCartItem,
} from "@/components/selling/transaction-cart";

export interface SalesCartRow {
  id: string;
  item: string;
  qty: string;
  price: string;
  delivered?: number;
  accessoryQuantities?: AccessoryQuantities;
  remarks?: string;
  deliveredWarehouse?: number;
  deliveredStore?: number;
  finalOrderQty?: number;
  fromQuotation?: boolean;
}

export function salesCartOrderLines(rows: SalesCartRow[], items: Item[]): SalesOrderLineItem[] | null {
  const lines: SalesOrderLineItem[] = [];
  for (const row of rows) {
    if (!row.item) continue;
    const nonStock = items.find((item) => item.id === row.item)?.maintainStock === false;
    const qty = nonStock ? 1 : Number(row.qty);
    if (!(qty > 0)) continue;
    let accessoryQuantities: Record<string, number> | undefined;
    if (nonStock && row.accessoryQuantities) {
      accessoryQuantities = {};
      for (const [id, value] of Object.entries(row.accessoryQuantities)) {
        const accessory = items.find((item) => item.id === id);
        const quantity = Number(value);
        if (!accessory || validateUomQuantity(quantity, accessory.uom)) {
          toast.error(`Enter a valid quantity for ${accessory?.itemName ?? id}.`);
          return null;
        }
        accessoryQuantities[id] = quantity;
      }
    }
    lines.push({
      id: row.id,
      itemId: row.item,
      qty,
      rate: Number(row.price) || 0,
      remarks: row.remarks,
      accessoryQuantities,
    });
  }
  if (!lines.length) {
    toast.error("Add at least one item with a valid quantity.");
    return null;
  }
  return lines;
}

export interface SalesSlip {
  id: string;
  type: "DC Slip" | "Sample Slip";
  facility: "Warehouse" | "Store";
  items: {
    name: string;
    qty: string;
    uom: string;
    warehouseQty?: string;
    storeQty?: string;
    service?: SlipServiceItem;
  }[];
}

export function SalesCartEditor({
  rows,
  onChangeRows,
  onSlipRowsChange = onChangeRows,
  onCreateSlip,
  activeSlipFilter,
  onClearSlipFilter,
  billingReviewOpen = false,
  recordId,
  onCreateRegularSlip,
  onRegularSelectionChange,
  onBillSlips,
  unissuedTableRef,
  billingPanels,
  shortageItemIds = [],
  disableAdd = false,
  locked = false,
  canCreateSlips = locked,
}: {
  rows: SalesCartRow[];
  onChangeRows: React.Dispatch<React.SetStateAction<SalesCartRow[]>>;
  onSlipRowsChange?: React.Dispatch<React.SetStateAction<SalesCartRow[]>>;
  onCreateSlip?: (slip: Omit<SalesSlip, "id">) => string | void;
  activeSlipFilter?: SalesSlip | null;
  onClearSlipFilter?: () => void;
  billingReviewOpen?: boolean;
  recordId?: string;
  onCreateRegularSlip?: (items: import("@/lib/sales-lifecycle-engine").FinalOrderLineItem[]) => void;
  onRegularSelectionChange?: (items: FinalOrderLineItem[], selectedRowCount: number) => void;
  onBillSlips?: (selection: SlipBillingSelection) => void;
  unissuedTableRef?: React.Ref<HTMLDivElement>;
  billingPanels?: { billed: React.ReactNode; unbilled: React.ReactNode };
  shortageItemIds?: string[];
  disableAdd?: boolean;
  locked?: boolean;
  canCreateSlips?: boolean;
}) {
  const {
    facilities,
    items,
    warehouseStockByItem,
    storeStockByItem,
    salesOrders,
    quotations,
    deliveryChallans,
    samples,
    finalOrders,
    financialTransactions,
    createDeliveryChallan,
    createSample,
  } = useCrmStore();
  const [selected, setSelected] = React.useState<string[]>([]);
  const [expandedRows, setExpandedRows] = React.useState<string[]>([]);
  const [txCartItems, setTxCartItems] = React.useState<TransactionCartItem[]>(
    []
  );
  const [slipType, setSlipType] = React.useState<"DC Slip" | "Sample Slip" | null>(
    null
  );
  const [slipWarehouseQty, setSlipWarehouseQty] = React.useState<
    Record<string, string>
  >({});
  const [slipStoreQty, setSlipStoreQty] = React.useState<
    Record<string, string>
  >({});
  const currentSo = React.useMemo(
    () => (recordId ? salesOrders.find((s) => s.id === recordId) : undefined),
    [recordId, salesOrders]
  );

  // Derive issued quantities and Final Order totals per item from shared records.
  const sharedItemProgress = React.useMemo(() => {
    const map = new Map<string, {
      delivered: number;
      salesReturned: number;
      warehouse: number;
      store: number;
      returnedWarehouse: number;
      returnedStore: number;
      finalOrderQty: number;
    }>();
    if (!recordId) return map;

    function progressFor(itemId: string) {
      let progress = map.get(itemId);
      if (!progress) {
        progress = {
          delivered: 0, salesReturned: 0, warehouse: 0, store: 0,
          returnedWarehouse: 0, returnedStore: 0, finalOrderQty: 0,
        };
        map.set(itemId, progress);
      }
      return progress;
    }

    const slips = [
      ...deliveryChallans.filter((dc) => dc.salesOrderId === recordId && dc.status !== "Cancelled"),
      ...samples.filter((sample) => sample.salesOrderId === recordId),
    ];
    for (const slip of slips) {
      for (const line of slip.items) {
        const progress = progressFor(line.itemId);
        progress.delivered += Math.max(0, line.qty - line.returnedQty);
        progress.warehouse += line.warehouseQty;
        progress.store += line.storeQty;
      }
      for (const record of slip.returns ?? []) {
        for (const line of record.items) {
          const progress = progressFor(line.itemId);
          progress.returnedWarehouse += line.warehouseQty;
          progress.returnedStore += line.storeQty;
          if (record.type === "SR") {
            progress.salesReturned += line.warehouseQty + line.storeQty;
          }
        }
      }
    }
    for (const fo of finalOrders) {
      if (fo.salesOrderId !== recordId) continue;
      for (const line of fo.items ?? []) {
        const progress = progressFor(line.itemId);
        progress.finalOrderQty += line.qty;
        if (!line.dcId && !line.sampleId) {
          const warehouse = line.warehouseQty ?? 0;
          const store = line.storeQty ?? 0;
          progress.warehouse += warehouse;
          progress.store += store;
          progress.delivered += warehouse + store;
        }
      }
      for (const record of fo.returns ?? []) {
        for (const line of record.items) {
          const progress = progressFor(line.itemId);
          progress.returnedWarehouse += line.warehouseQty;
          progress.returnedStore += line.storeQty;
          if (record.type === "SR") {
            progress.salesReturned += line.warehouseQty + line.storeQty;
          }
          progress.delivered -= line.warehouseQty + line.storeQty;
        }
      }
    }
    return map;
  }, [deliveryChallans, finalOrders, recordId, samples]);

  const effectiveRows = React.useMemo(
    () =>
      rows.map((r) => {
        const prog = r.item ? sharedItemProgress.get(r.item) : undefined;
        if (!prog) return r;
        return {
          ...r,
          delivered: Math.max(0, prog.delivered),
          deliveredWarehouse: prog.warehouse,
          deliveredStore: prog.store,
          finalOrderQty: Math.max(r.finalOrderQty ?? 0, prog.finalOrderQty),
        };
      }),
    [rows, sharedItemProgress]
  );

  const stockByItem = React.useMemo(() => {
    const map: Record<string, { warehouse: number; store: number }> = {};
    for (const it of items) {
      map[it.id] = {
        warehouse: warehouseStockByItem[it.id] ?? 0,
        store: storeStockByItem[it.id] ?? 0,
      };
    }
    return map;
  }, [items, storeStockByItem, warehouseStockByItem]);

  function pendingDeliveryQty(row: SalesCartRow) {
    // A Sales Return changes net issued stock without reopening delivery.
    const salesReturned = sharedItemProgress.get(row.item)?.salesReturned ?? 0;
    return Math.max(0, (Number(row.qty) || 0) - (row.delivered ?? 0) - salesReturned);
  }

  const nonStockIds = new Set(items.filter((item) => item.maintainStock === false).map((item) => item.id));
  const serviceBillings = new Map<string, { finalOrderId: string; amount: number }[]>();
  for (const order of finalOrders) {
    if (order.salesOrderId !== recordId) continue;
    for (const line of order.items ?? []) {
      if (!nonStockIds.has(line.itemId)) continue;
      const entries = serviceBillings.get(line.itemId) ?? [];
      entries.push({
        finalOrderId: order.id,
        amount: line.qty * line.rate,
      });
      serviceBillings.set(line.itemId, entries);
    }
  }
  const serviceBilledAmount = (itemId: string) =>
    (serviceBillings.get(itemId) ?? []).reduce((sum, entry) => sum + entry.amount, 0);
  const selectableRows = effectiveRows.filter((row) => row.item && (nonStockIds.has(row.item)
    ? Number(row.price) > serviceBilledAmount(row.item) || !serviceBillings.has(row.item)
    : pendingDeliveryQty(row) > 0));
  const selectedCartRows = selectableRows.filter((row) => selected.includes(row.id));
  const selectedRegularItems = selectedCartRows.flatMap<FinalOrderLineItem>((row) => {
    if (nonStockIds.has(row.item)) return [{ itemId: row.item, qty: 1, rate: Number(row.price) || 0, nonStock: true, itemName: items.find((item) => item.id === row.item)?.itemName }];
    const qty = Math.min(pendingDeliveryQty(row), Math.max(0, Number(row.qty) - (row.finalOrderQty ?? 0)));
    return qty > 0 ? [{ itemId: row.item, qty, rate: Number(row.price) || 0, itemName: items.find((item) => item.id === row.item)?.itemName, uom: items.find((item) => item.id === row.item)?.uom }] : [];
  });
  React.useLayoutEffect(() => {
    onRegularSelectionChange?.(selectedRegularItems, selectedCartRows.length);
  }, [onRegularSelectionChange, selectedRegularItems, selectedCartRows.length]);
  React.useLayoutEffect(() => () => {
    onRegularSelectionChange?.([], 0);
  }, [onRegularSelectionChange]);
  const sourceQuotation = quotations.find((quote) => quote.id === currentSo?.quotationId);
  const quotationRows = sourceQuotation ? getQuotationSalesOrderItems(sourceQuotation) : [];
  const demandRows = effectiveRows.flatMap((row) => {
    if (!row.item) return [];
    const nonStock = nonStockIds.has(row.item);
    const billed = (row.finalOrderQty ?? 0) > 0;
    const sourceLine = quotationRows.find((line) =>
      line.id === row.id && line.itemId === row.item
    ) ?? quotationRows.find((line) => line.itemId === row.item);
    return [{
      itemId: row.item,
      rowId: row.id,
      label: items.find((item) => item.id === row.item)?.itemName ?? row.item,
      quantity: nonStock ? 0 : pendingDeliveryQty(row),
      accessoryQuantities: nonStock && !billed
        ? row.accessoryQuantities ?? quotationAccessoryQuantities(sourceLine)
        : undefined,
    }];
  });
  const aggregateDemandByItem = aggregateStockDemand(demandRows, items);
  const demandBreakdown: Record<string, { label: string; quantity: number }[]> = {};
  const remainingStock = new Map<string, number>();
  const shortagesByRow = new Map<string, Record<string, number>>();
  for (const row of demandRows) {
    const shortages: Record<string, number> = {};
    shortagesByRow.set(row.rowId, shortages);
    const demands = row.accessoryQuantities ?? { [row.itemId]: row.quantity };
    for (const [id, value] of Object.entries(demands)) {
      const quantity = Number(value);
      if (!aggregateDemandByItem[id] || !Number.isFinite(quantity) || quantity <= 0) continue;
      const stock = stockByItem[id];
      const available = remainingStock.get(id) ?? Math.max(0, (stock?.warehouse ?? 0) + (stock?.store ?? 0));
      shortages[id] = Math.max(0, quantity - available);
      remainingStock.set(id, Math.max(0, available - quantity));
      const label = row.accessoryQuantities ? `Accessory under ${row.label}` : "Standalone line";
      (demandBreakdown[id] ??= []).push({ label, quantity });
    }
  }

  function openSlipDialog(type: "DC Slip" | "Sample Slip") {
    const selectedRows = selectableRows.filter((r) => selected.includes(r.id));
    if (selectedRows.length === 0) {
      toast.error("Select at least one item to create a slip.");
      return;
    }
    if (!canCreateSlips) {
      toast.error(currentSo?.status === "Confirmed"
        ? "Save your Sales Order edits before creating a slip."
        : "Confirm the Sales Order before creating a slip.");
      return;
    }
    const eligibleRows = type === "Sample Slip"
      ? selectedRows.filter((row) => !nonStockIds.has(row.item))
      : selectedRows;
    if (!eligibleRows.length) {
      toast.error("Service items cannot be added to a Sample Slip. Select stocked items.");
      return;
    }
    if (eligibleRows.length < selectedRows.length) {
      toast.info("Service items were excluded from the Sample Slip.");
    }
    const nextItems: TransactionCartItem[] = eligibleRows.map((r) => {
      const matched = items.find((it) => it.id === r.item);
      const stock = stockByItem[r.item] ?? { warehouse: 0, store: 0 };
      const pendingQty = pendingDeliveryQty(r);
      return {
        rowId: r.id,
        ...(matched?.maintainStock === false ? { service: { itemId: r.item, accessories: [] } } : {}),
        itemName: matched?.itemName ?? "Unselected Item",
        uom: matched?.uom ?? "—",
        pendingQty,
        warehouseAvail: stock.warehouse,
        storeAvail: stock.store,
        warehouseQty: type === "DC Slip" ? "" : "0",
        storeQty: type === "DC Slip" ? "" : "0",
      };
    });
    setTxCartItems(nextItems);
    setSlipType(type);
  }

  function handleConfirmTxCart(meta?: {
    returnDate?: string;
    }) {
    if (!slipType) return;
    const slipItems = txCartItems
      .filter((it) => (Number(it.warehouseQty) || 0) + (Number(it.storeQty) || 0) > 0)
      .map((it) => ({
        name: it.itemName,
        qty: String((Number(it.warehouseQty) || 0) + (Number(it.storeQty) || 0)),
        uom: it.uom,
        warehouseQty: String(Number(it.warehouseQty) || 0),
        storeQty: String(Number(it.storeQty) || 0),
      }));
    const hasStore = txCartItems.some((it) => (Number(it.storeQty) || 0) > 0);
    const facilityLabel: "Warehouse" | "Store" = hasStore ? "Store" : "Warehouse";

    let createdId: string;
    const todayStr = new Date().toISOString().slice(0, 10);
    const activeItems = txCartItems.filter(
      (it) => !it.service && (Number(it.warehouseQty) || 0) + (Number(it.storeQty) || 0) > 0
    );
    const services = txCartItems.flatMap((item) => item.service ? [item.service] : []);

    if (slipType === "DC Slip") {
      const dcRes = createDeliveryChallan({
        salesOrderId: recordId ?? "SO-001",
        partyName: currentSo?.partyName ?? "",
        date: todayStr,
        services,
        items: activeItems.map((it) => {
          const row = rows.find((r) => r.id === it.rowId);
          return {
            itemId: row?.item ?? it.rowId,
            warehouseQty: Number(it.warehouseQty) || 0,
            storeQty: Number(it.storeQty) || 0,
            rate: Number(row?.price) || 0,
          };
        }),
      });
      if (dcRes.error || !dcRes.dc) {
        toast.error(dcRes.error || "Failed to create Delivery Challan.");
        return;
      }
      createdId = dcRes.dc.id;
      toast.success(`Delivery Challan (${createdId}) created.`);
    } else {
      if (!meta?.returnDate) {
        toast.error("Select a sample follow-up date.");
        return;
      }
      const smpRes = createSample({
        salesOrderId: recordId,
        partyName: currentSo?.partyName ?? "",
        salesExecutive: currentSo?.salesExecutive,
        issueDate: todayStr,
        expectedReturnDate: meta.returnDate,
        items: activeItems.map((it) => {
          const row = rows.find((r) => r.id === it.rowId);
          return {
            itemId: row?.item ?? it.rowId,
            warehouseQty: Number(it.warehouseQty) || 0,
            storeQty: Number(it.storeQty) || 0,
            rate: Number(row?.price) || 0,
          };
        }),
      });
      if (smpRes.error || !smpRes.sample) {
        toast.error(smpRes.error || "Failed to create Sample Slip.");
        return;
      }
      createdId = smpRes.sample.id;
      toast.success(`Sample Slip (${createdId}) created.`);
    }

    if (onCreateSlip) {
      onCreateSlip({
        type: slipType,
        facility: facilityLabel,
        items: slipItems,
      });
    }

    if (slipType === "DC Slip") {
      const byRowId = new Map(txCartItems.map((it) => [it.rowId, it]));
      onSlipRowsChange((prev) =>
        prev.map((r) => {
          const tx = byRowId.get(r.id);
          if (!tx) return r;
          const whAdd = Number(tx.warehouseQty) || 0;
          const stAdd = Number(tx.storeQty) || 0;
          const deduct = whAdd + stAdd;
          return {
            ...r,
            delivered: (r.delivered ?? 0) + deduct,
            deliveredWarehouse: (r.deliveredWarehouse ?? 0) + whAdd,
            deliveredStore: (r.deliveredStore ?? 0) + stAdd,
          };
        })
      );
    }
    setSlipType(null);
    setTxCartItems([]);
    setSelected([]);
  }

  const orderValue = effectiveRows.reduce(
    (sum, r) => sum + (nonStockIds.has(r.item) ? 1 : Number(r.qty) || 0) * (Number(r.price) || 0),
    0
  );
  const deliveredValue = effectiveRows.reduce(
    (sum, r) => sum + (nonStockIds.has(r.item) ? 0 : (r.delivered ?? 0) * (Number(r.price) || 0)),
    0
  );
  const finalOrderValueExGst = effectiveRows.reduce(
    (sum, r) => sum + (nonStockIds.has(r.item) ? serviceBilledAmount(r.item) : (r.finalOrderQty ?? 0) * (Number(r.price) || 0)),
    0
  );
  const finalOrderValue = Math.round(finalOrderValueExGst * 1.18);
  const lifecycleTransactions = React.useMemo(
    () =>
      filterLifecycleRecords(financialTransactions, {
        salesOrderId: recordId,
        quotationId: currentSo?.quotationId,
        enquiryId: currentSo?.enquiryId,
      }),
    [currentSo?.enquiryId, currentSo?.quotationId, financialTransactions, recordId]
  );
  const balanceSummary = React.useMemo(
    () => computeCustomerBalance(finalOrderValue, lifecycleTransactions),
    [finalOrderValue, lifecycleTransactions]
  );
  const paymentReceived = balanceSummary.paymentsReceived;
  const paymentCount = lifecycleTransactions.filter(
    (tx) => tx.type === "Payment" && tx.status === "Finalized"
  ).length;
  const remainingFinalOrderValue = Math.max(0, orderValue - finalOrderValueExGst);
  const finalOrderOutstanding = Math.max(0, balanceSummary.balance);
  const totalPayable = Math.round(orderValue * 1.18);
  const lineCount = effectiveRows.filter((r) => Boolean(r.item)).length;

  const stockOrderValue = effectiveRows.reduce(
    (sum, row) => sum + (nonStockIds.has(row.item) ? 0 : (Number(row.qty) || 0) * (Number(row.price) || 0)),
    0
  );
  const fulfilmentPct =
    stockOrderValue > 0 ? Math.min(100, Math.round((deliveredValue / stockOrderValue) * 100)) : 0;
  const finalOrderPct =
    orderValue > 0 ? Math.min(100, Math.round((finalOrderValueExGst / orderValue) * 100)) : 0;
  const collectionPct =
    totalPayable > 0 ? Math.min(100, Math.round((paymentReceived / totalPayable) * 100)) : 0;

  return (
    <div className={`w-full min-w-0 max-w-full ${billingPanels ? "lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-8" : ""}`}>
      <div className="mb-4 space-y-4 rounded-lg border border-border/60 bg-background/35 px-6 py-4 backdrop-blur-md">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              ORDER VALUE
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(orderValue)}
            </p>
            <p className="text-xs text-muted-foreground">
              ex-GST · {lineCount} {lineCount === 1 ? "line" : "lines"}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              ISSUED VALUE
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(deliveredValue)}
            </p>
            <p className="text-xs text-muted-foreground">
              ex-GST · {fulfilmentPct}% fulfilled
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              FINAL ORDER VALUE
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(finalOrderValue)}
            </p>
            <p className="text-xs text-muted-foreground">
              incl. GST · {finalOrderValueExGst > 0 ? "1+" : "0"} final orders
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              PAYMENT RECEIVED
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(paymentReceived)}
            </p>
            <p className="text-xs text-muted-foreground">
              {paymentCount} {paymentCount === 1 ? "payment" : "payments"}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              REMAINING ORDER VALUE
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(remainingFinalOrderValue)}
            </p>
            <p className="text-xs text-muted-foreground">ex-GST · remaining</p>
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              FINAL ORDER OUTSTANDING
            </p>
            <p className="text-lg font-semibold tabular-nums tracking-tight">
              {formatCurrency(finalOrderOutstanding)}
            </p>
            <p className="text-xs text-muted-foreground">after allocations</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-border/40 pt-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Fulfilment</span>
              <span className="font-medium tabular-nums">
                {fulfilmentPct}% · {formatCurrency(deliveredValue)} /{" "}
                {formatCurrency(stockOrderValue)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${fulfilmentPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Final Orders</span>
              <span className="font-medium tabular-nums">
                {finalOrderPct}% · {formatCurrency(finalOrderValueExGst)} /{" "}
                {formatCurrency(orderValue)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${finalOrderPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Collection</span>
              <span className="font-medium tabular-nums">
                {collectionPct}% · {formatCurrency(paymentReceived)} /{" "}
                {formatCurrency(totalPayable)}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {activeSlipFilter && (() => {
        const slip = activeSlipFilter;
        const isSample = slip.type === "Sample Slip";
        const matchedDc = isSample ? undefined : deliveryChallans.find((dc) => dc.id === slip.id && dc.salesOrderId === recordId);
        const matchedSample = isSample ? samples.find((sample) => sample.id === slip.id) : undefined;
        const canBillSlip = matchedDc
          ? matchedDc.status !== "Cancelled" && matchedDc.status !== "Returned" &&
            (hasUnbilledServices(matchedDc) || matchedDc.items.some((line) => line.qty > line.returnedQty + line.billedQty))
          : Boolean(matchedSample && matchedSample.status !== "Returned" &&
            (hasUnbilledServices(matchedSample) || matchedSample.items.some((line) => line.qty > line.returnedQty + (line.finalOrderQty ?? 0))));
        const closeSlip = () => onClearSlipFilter?.();
        return (
          <SlipCreationDialog
            title={`${slip.type} ${slip.id}`}
            open={!billingReviewOpen}
            onClose={closeSlip}
          >
            <TransactionCart
              type={slip.type}
              mode="view"
              inDialog
              slipId={slip.id}
              slipStatus={matchedDc?.status ?? (matchedSample && !hasUnbilledServices(matchedSample) &&
                (matchedSample.servicesBilled || matchedSample.items.some((line) => (line.finalOrderQty ?? 0) > 0)) &&
                matchedSample.items.every((line) => (line.finalOrderQty ?? 0) + line.returnedQty >= line.qty)
                  ? "Billed"
                  : matchedSample?.status === "Converted" ? "Issued" : matchedSample?.status)}
              recordId={recordId}
              sampleExpectedReturnDate={matchedSample?.expectedReturnDate}
              items={slip.items.map((it, idx) => {
                const matchedItem = items.find((item) => item.itemName === it.name || item.id === it.name);
                const sampleLine = matchedSample?.items.find((line) => line.itemId === (matchedItem?.id ?? it.name));
                return {
                  rowId: `${slip.id}-${idx}`,
                  itemId: matchedItem?.id ?? it.name,
                  itemName: it.name,
                  uom: it.uom,
                  service: it.service,
                  pendingQty: 0,
                  warehouseAvail: 0,
                  storeAvail: 0,
                  warehouseQty: it.warehouseQty ?? (slip.facility === "Warehouse" ? it.qty : "0"),
                  storeQty: it.storeQty ?? (slip.facility === "Store" ? it.qty : "0"),
                  returnedQty: sampleLine?.returnedQty ?? 0,
                  convertedQty: sampleLine?.convertedQty ?? 0,
                  finalOrderQty: sampleLine?.finalOrderQty ?? 0,
                };
              })}
              onChangeItems={() => {}}
              onCancel={closeSlip}
              onConfirm={() => {}}
              onReviewBilling={canBillSlip && onBillSlips ? () =>
                onBillSlips({ dcIds: isSample ? [] : [slip.id], sampleIds: isSample ? [slip.id] : [] })
              : undefined}
            />
          </SlipCreationDialog>
        );
      })()}

      <SlipCreationDialog
        open={Boolean(slipType)}
        title={slipType === "DC Slip" ? "Create DC Slip" : "Create Sample Slip"}
        onClose={() => {
          setSlipType(null);
          setTxCartItems([]);
        }}
      >
        {slipType && (
          <TransactionCart
            type={slipType}
            mode="create"
            inDialog
            recordId={recordId}
            items={txCartItems}
            onChangeItems={setTxCartItems}
            onCancel={() => {
              setSlipType(null);
              setTxCartItems([]);
            }}
            onConfirm={handleConfirmTxCart}
          />
        )}
      </SlipCreationDialog>

      <div
        ref={unissuedTableRef}
        className={`w-full min-w-0 max-w-full space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md transition-opacity duration-200 lg:col-start-1 lg:row-start-2 ${
          slipType ? "pointer-events-none opacity-60" : ""
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-foreground">Unissued and Unbilled</h3>
            {selected.length > 0 && (
              <p className="text-xs font-medium text-muted-foreground">
                {selected.length} item(s) selected
              </p>
            )}
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={Boolean(slipType)}
              onClick={() => {
                if (!selectedRegularItems.length) {
                  toast.error("Select at least one item to create a slip.");
                  return;
                }
                if (!canCreateSlips || !onCreateRegularSlip) {
                  toast.error(currentSo?.status === "Confirmed"
                    ? "Save your Sales Order edits before creating a slip."
                    : "Confirm the Sales Order before creating a slip.");
                  return;
                }
                onCreateRegularSlip(selectedRegularItems);
              }}
              className="h-7 gap-1.5 border border-indigo-800/20 bg-indigo-100 text-xs text-indigo-800 hover:bg-indigo-200 dark:border-indigo-400/45 dark:bg-indigo-950 dark:text-indigo-300 dark:hover:bg-indigo-900"
            >
              <FileText className="h-3.5 w-3.5" />
              Create Regular Slip
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={Boolean(slipType)}
              onClick={() => openSlipDialog("DC Slip")}
              className="h-7 gap-1.5 border border-pink-800/20 bg-pink-100 text-xs text-pink-800 hover:bg-pink-200 dark:border-pink-400/45 dark:bg-pink-950 dark:text-pink-300 dark:hover:bg-pink-900"
            >
              <FileText className="h-3.5 w-3.5" />
              Create DC Slip
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={Boolean(slipType)}
              onClick={() => openSlipDialog("Sample Slip")}
              className="h-7 gap-1.5 border border-foreground/20 text-xs dark:border-white/15"
            >
              <FileText className="h-3.5 w-3.5" />
              Create Sample Slip
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-8">
                <Checkbox
                  checked={selectableRows.length > 0 && selectableRows.every((row) => selected.includes(row.id))}
                  onCheckedChange={(checked) =>
                    setSelected(checked === true ? selectableRows.map((r) => r.id) : [])
                  }
                />
              </TableHead>
              <TableHead className="w-8 text-center" />
              <TableHead className="w-56 max-w-[240px]">Item Name</TableHead>
              <TableHead className="w-20">Ordered</TableHead>
              <TableHead className="w-24">Price</TableHead>
              <TableHead className="w-28 pr-4 text-right">Amount</TableHead>
              <TableHead className="w-24 text-center">Available</TableHead>
              <TableHead className="w-20 text-center">Shortage</TableHead>
              <TableHead className="w-24 text-center">Issued</TableHead>
              <TableHead className="w-20 text-center">Pending</TableHead>
              <TableHead className="w-20 text-center">Billed</TableHead>
              <TableHead className="w-16 text-center" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {effectiveRows.map((row, idx) => {
              const matched = items.find((it) => it.id === row.item);
              const stock = stockByItem[row.item] ?? {
                warehouse: 0,
                store: 0,
              };
              const nonStock = nonStockIds.has(row.item);
              const tags = nonStock ? row.accessoryQuantities ?? quotationAccessoryQuantities(
                quotationRows.find((line) => line.id === row.id && line.itemId === row.item) ??
                quotationRows.find((line) => line.itemId === row.item)
              ) : undefined;
              const rowShortages = shortagesByRow.get(row.id) ?? {};
              const priceNum = Number(row.price);
              const qtyNum = nonStock ? 1 : Number(row.qty) || 0;
              const availableTotal = stock.warehouse + stock.store;
              const deliveredQty = row.delivered ?? 0;
              const progress = sharedItemProgress.get(row.item);
              const warehouseOut = row.deliveredWarehouse ?? deliveredQty;
              const storeOut = row.deliveredStore ?? 0;
              const warehouseReturned = progress?.returnedWarehouse ?? 0;
              const storeReturned = progress?.returnedStore ?? 0;
              const totalOut = warehouseOut + storeOut;
              const totalReturned = Math.max(warehouseReturned + storeReturned, totalOut - deliveredQty);
              const pendingQty = pendingDeliveryQty(row);
              const finalOrderQty = row.finalOrderQty ?? 0;
              const isExpanded = expandedRows.includes(row.id);
              const isSelectable = selectableRows.some((candidate) => candidate.id === row.id);
              return (
                <React.Fragment key={row.id}>
                <TableRow className="border-border/60">
                  <TableCell>
                    <Checkbox
                      disabled={!isSelectable}
                      checked={isSelectable && selected.includes(row.id)}
                      onCheckedChange={(checked) =>
                        setSelected((prev) =>
                          checked === true
                            ? [...prev, row.id]
                            : prev.filter((id) => id !== row.id)
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                    {idx + 1}
                  </TableCell>
                  <TableCell>
                    {locked ? (
                      <span className="text-xs font-medium">
                        {matched?.itemName ?? row.item}
                      </span>
                    ) : (
                      <ItemCombobox
                        value={row.item}
                        className="h-7 text-xs [&_input]:text-xs"
                        excludeIds={rows
                          .filter((r) => r.id !== row.id && r.item)
                          .map((r) => r.item)}
                        onValueChange={(val) =>
                          onChangeRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, item: val, accessoryQuantities: undefined } : r
                            )
                          )
                        }
                      />
                    )}
                  </TableCell>
                  {nonStock ? (
                    Object.keys(tags ?? {}).length > 0 ? (
                      <TableCell>
                        <SavedAccessoriesPopover quantities={tags ?? {}} />
                      </TableCell>
                    ) : (
                      <TableCell className="text-xs text-muted-foreground">—</TableCell>
                    )
                  ) : (
                    <>
                      <TableCell>
                        {locked ? (
                          <span className="text-xs tabular-nums">{row.qty}</span>
                        ) : (
                          <Input
                            type="number"
                            min={1}
                            value={row.qty}
                            onChange={(e) =>
                              onChangeRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, qty: e.target.value }
                                    : r
                                )
                              )
                            }
                            className="h-7 w-16 text-xs tabular-nums"
                          />
                        )}
                      </TableCell>
                    </>
                  )}
                  <TableCell>
                    {locked ? (
                      <span className="text-xs tabular-nums">
                        {row.price ? `₹${Number(row.price).toLocaleString("en-IN")}` : "—"}
                      </span>
                    ) : (
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="0.00"
                        value={row.price}
                        onChange={(e) =>
                          onChangeRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id
                                ? { ...r, price: e.target.value }
                                : r
                            )
                          )
                        }
                        className="h-7 w-24 text-xs tabular-nums"
                      />
                    )}
                  </TableCell>
                  <TableCell className="pr-4 text-right text-xs font-medium tabular-nums">
                    {row.price && !Number.isNaN(priceNum)
                      ? `₹${(qtyNum * priceNum).toLocaleString("en-IN")}`
                      : "—"}
                  </TableCell>
                  <TableCell className="text-center text-xs tabular-nums">
                    {nonStock ? (
                      <AccessoryStockPopover quantities={tags ?? {}} field="available" />
                    ) : row.item && !nonStock ? (
                      <Popover>
                        <PopoverTrigger
                          render={
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#15803D] transition-colors hover:bg-[#BBF7D0] dark:bg-[#2f9e44]/20 dark:text-[#40c057] dark:hover:bg-[#2f9e44]/30"
                            />
                          }
                        >
                          {availableTotal}
                          <ChevronDown className="h-3 w-3" />
                        </PopoverTrigger>
                        <PopoverContent className="w-64 bg-white p-3 shadow-xl dark:bg-zinc-950" align="center">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold">
                              Available Stock
                            </p>
                            <div className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between text-muted-foreground">
                                <span>Location</span>
                                <span>Available</span>
                              </div>
                              <div className="flex items-center justify-between border-t border-border/40 pt-1.5">
                                <span className="flex items-center gap-1.5">
                                  <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
                                  {facilities.Warehouse.name}
                                </span>
                                <span className="font-medium tabular-nums">
                                  {stock.warehouse} {items.find((it) => it.id === row.item)?.uom ?? "—"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1.5">
                                  <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                  {facilities.Store.name}
                                </span>
                                <span className="font-medium tabular-nums">
                                  {stock.store} {items.find((it) => it.id === row.item)?.uom ?? "—"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between border-t border-border/40 pt-1.5 font-semibold">
                                <span>Total Available</span>
                                <span className="tabular-nums">
                                  {availableTotal} {items.find((it) => it.id === row.item)?.uom ?? "—"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className={`text-center text-xs font-semibold tabular-nums ${
                    Object.entries(rowShortages).some(([id, shortage]) => shortage > 0 && shortageItemIds.includes(id))
                      ? "bg-destructive/15 ring-1 ring-inset ring-destructive/60"
                      : ""
                  }`}>
                    {nonStock ? (
                      <AccessoryStockPopover quantities={tags ?? {}} field="shortage" aggregateDemandByItem={aggregateDemandByItem} demandBreakdown={demandBreakdown} rowShortages={rowShortages} />
                    ) : row.item && !nonStock ? (
                      (() => {
                        const shortage = rowShortages[row.item] ?? 0;
                        return shortage > 0 ? (
                          <span className="text-destructive">{shortage}</span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        );
                      })()
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-center text-xs tabular-nums">
                    {row.item && !nonStock ? (
                      <Popover>
                        <PopoverTrigger
                          render={
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-md bg-[#DBEAFE] px-2 py-0.5 font-semibold text-[#1D4ED8] transition-colors hover:bg-[#BFDBFE] dark:bg-[#3b82f6]/15 dark:text-[#60a5fa] dark:hover:bg-[#3b82f6]/25"
                            />
                          }
                        >
                          {deliveredQty}
                          <ChevronDown className="h-3 w-3" />
                        </PopoverTrigger>
                        <PopoverContent className="w-72 bg-white p-3 shadow-xl dark:bg-zinc-950" align="center">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold">
                              Issued Breakdown
                            </p>
                            <div className="grid grid-cols-4 gap-1 text-[11px] text-muted-foreground">
                              <span>Location</span>
                              <span className="text-right">Out</span>
                              <span className="text-right">Ret</span>
                              <span className="text-right">Net</span>
                            </div>
                            <div className="grid grid-cols-4 gap-1 border-t border-border/40 pt-1.5 text-xs tabular-nums">
                              <span className="flex items-center gap-1">
                                <Warehouse className="h-3 w-3 shrink-0 text-muted-foreground" />
                                {facilities.Warehouse.name}
                              </span>
                              <span className="text-right">
                                {warehouseOut}
                              </span>
                              <span className="text-right">{warehouseReturned}</span>
                              <span className="text-right font-medium">
                                {warehouseOut - warehouseReturned}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1 text-xs tabular-nums">
                              <span className="flex items-center gap-1">
                                <Store className="h-3 w-3 text-muted-foreground" />
                                {facilities.Store.name}
                              </span>
                              <span className="text-right">
                                {storeOut}
                              </span>
                              <span className="text-right">{storeReturned}</span>
                              <span className="text-right font-medium">
                                {storeOut - storeReturned}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1 border-t border-border/40 pt-1.5 text-xs font-semibold tabular-nums">
                              <span>Total</span>
                              <span className="text-right">{totalOut}</span>
                              <span className="text-right">{totalReturned}</span>
                              <span className="text-right">{deliveredQty}</span>
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-center text-xs font-semibold text-[#B54708] tabular-nums dark:text-[#fbbf24]">
                    {nonStock ? formatCurrency(Math.max(0, priceNum - serviceBilledAmount(row.item))) : row.item ? pendingQty : "—"}
                  </TableCell>
                  <TableCell className="text-center text-xs tabular-nums text-muted-foreground">
                    {nonStock ? (
                      <Popover>
                        <PopoverTrigger render={<button type="button" className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground underline decoration-dotted underline-offset-4 hover:bg-foreground/5" />}>
                          {formatCurrency(serviceBilledAmount(row.item))}
                        </PopoverTrigger>
                        <PopoverContent className="w-80 space-y-2 bg-white p-3 shadow-xl dark:bg-zinc-950" align="center">
                          <p className="text-xs font-semibold">Service billing</p>
                          <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
                            {(serviceBillings.get(row.item) ?? []).map((entry, index) => (
                              <div key={`${entry.finalOrderId}-${index}`} className="flex justify-between gap-3 border-b border-border/40 pb-2">
                                <span>{entry.finalOrderId}</span>
                                <span className="font-medium tabular-nums">{formatCurrency(entry.amount)}</span>
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-between text-xs"><span>Remaining</span><span className="font-medium">{formatCurrency(Math.max(0, priceNum - serviceBilledAmount(row.item)))}</span></div>
                        </PopoverContent>
                      </Popover>
                    ) : row.item ? (
                      finalOrderQty > 0 ? (
                        <Popover>
                          <PopoverTrigger
                            render={
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-foreground underline decoration-dotted underline-offset-4 hover:bg-foreground/5"
                              />
                            }
                          >
                            {finalOrderQty}
                          </PopoverTrigger>
                          <PopoverContent className="w-64 bg-white p-3 shadow-xl dark:bg-zinc-950" align="center">
                            <div className="space-y-2 text-xs">
                              <p className="font-semibold">Final Order Qty</p>
                              <div className="flex items-center justify-between border-t border-border/40 pt-1.5">
                                <span className="text-muted-foreground">
                                  Total in Final Orders
                                </span>
                                <span className="font-semibold tabular-nums">
                                  {finalOrderQty} {items.find((it) => it.id === row.item)?.uom ?? "—"}
                                </span>
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      ) : (
                        finalOrderQty
                      )
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {idx === rows.length - 1 && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          disabled={disableAdd || locked}
                          aria-label="Add item"
                          onClick={() =>
                            onChangeRows((prev) => [
                              ...prev,
                              {
                                id: `so-${Date.now()}`,
                                item: "",
                                qty: "1",
                                price: "",
                              },
                            ])
                          }
                          className={ADD_ROW_ICON_BUTTON_CLASS}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                      {!locked && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove item"
                          onClick={() =>
                            onChangeRows((prev) =>
                              prev.length > 1
                                ? prev.filter((r) => r.id !== row.id)
                                : [{ ...row, item: "", qty: "1", price: "" }]
                            )
                          }
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
                {isExpanded && row.item && (
                  <TableRow className="border-border/40 bg-foreground/[0.02] hover:bg-foreground/[0.02] dark:bg-white/[0.02]">
                    <TableCell colSpan={10} className="py-2.5 pl-12 pr-36">
                      <div className="flex flex-wrap items-center justify-end gap-6 text-xs text-muted-foreground">
                        <span className="flex items-center gap-2">
                          {facilities.Warehouse.name} (Avail:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {stock.warehouse}
                          </span>
                          )
                          {slipType && selected.includes(row.id) && (
                            <Input
                              type="number"
                              min={0}
                              value={slipWarehouseQty[row.id] ?? "0"}
                              onChange={(e) =>
                                setSlipWarehouseQty((prev) => ({
                                  ...prev,
                                  [row.id]: e.target.value,
                                }))
                              }
                              className="h-7 w-16 border-blue-500/50 bg-blue-500/10 text-right text-xs font-medium text-blue-700 tabular-nums focus-visible:ring-blue-500/30 dark:border-blue-400/40 dark:bg-blue-500/15 dark:text-blue-300"
                            />
                          )}
                        </span>
                        <span className="flex items-center gap-2">
                          {facilities.Store.name} (Avail:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {stock.store}
                          </span>
                          )
                          {slipType && selected.includes(row.id) && (
                            <Input
                              type="number"
                              min={0}
                              value={slipStoreQty[row.id] ?? "0"}
                              onChange={(e) =>
                                setSlipStoreQty((prev) => ({
                                  ...prev,
                                  [row.id]: e.target.value,
                                }))
                              }
                              className="h-7 w-16 border-blue-500/50 bg-blue-500/10 text-right text-xs font-medium text-blue-700 tabular-nums focus-visible:ring-blue-500/30 dark:border-blue-400/40 dark:bg-blue-500/15 dark:text-blue-300"
                            />
                          )}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Click available or dispatched quantities for a detailed breakdown.
      </p>
      </div>
      {billingPanels && (
        <>
          <div className="mt-4 min-w-0 lg:col-start-1 lg:row-start-3">
            {billingPanels.billed}
          </div>
          <div className="relative mt-4 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-2 lg:mt-0">
            {/* Fill both rows without letting the slip list determine their height. */}
            <div className="lg:absolute lg:inset-0 lg:flex lg:min-h-0 lg:flex-col">
              {billingPanels.unbilled}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
