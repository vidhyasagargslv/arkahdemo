"use client";

import * as React from "react";
import { ArrowDownLeft, Calendar as CalendarIcon, Plus, X } from "lucide-react";

import type { SalesStage } from "@/components/sales/activity-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
import { useCrmStore } from "@/lib/crm-store";
import { finalOrdersEligibleForSalesReturn, returnableFinalOrderQty, returnableServiceAccessoryQty } from "@/lib/sales-lifecycle-engine";

type ReturnType = "Material Return" | "Sales Return";

function DateCellPicker({
  date,
  onChange,
}: {
  date: Date;
  onChange: (next: Date) => void;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full justify-start gap-1.5 border-border/60 bg-background/40 px-2.5 text-left text-xs font-normal"
          />
        }
      >
        <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">
          {date.toLocaleDateString(undefined, { dateStyle: "medium" })}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={(d) => {
            if (d) {
              onChange(d);
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function RecordReturn({
  stage = "Sales Order",
  salesOrderId = "",
  partyName = "",
  availableItems = [],
  onClose,
}: {
  stage?: SalesStage;
  salesOrderId?: string;
  partyName?: string;
  availableItems?: { name: string; uom: string }[];
  nextMrNumber?: number;
  nextSrNumber?: number;
  onClose?: () => void;
}) {
  const {
    facilities,
    items: storeItems,
    deliveryChallans,
    samples,
    finalOrders,
    returnItemsAcrossSources,
  } = useCrmStore();
  const itemOptions = React.useMemo(() => {
    if (availableItems.length > 0) return availableItems;
    return storeItems.filter((item) => item.maintainStock !== false).map((it) => ({ name: it.itemName, uom: it.uom }));
  }, [availableItems, storeItems]);
  const salesReturnOrders = React.useMemo(
    () => finalOrdersEligibleForSalesReturn(finalOrders, salesOrderId || undefined),
    [finalOrders, salesOrderId]
  );
  const salesReturnItemOptions = React.useMemo(() => {
    const seen = new Set<string>();
    return salesReturnOrders
      .flatMap((order) => order.items ?? [])
      .flatMap((line) => {
        const item = storeItems.find((candidate) => candidate.id === line.itemId);
        if (line.nonStock || item?.maintainStock === false) return [];
        const name = line.itemName ?? item?.itemName ?? line.itemId;
        if (seen.has(name)) return [];
        seen.add(name);
        return [{ name, uom: line.uom ?? item?.uom ?? "PCS" }];
      });
  }, [salesReturnOrders, storeItems]);

  const [returnType, setReturnType] =
    React.useState<ReturnType>("Material Return");
  const [openSelect, setOpenSelect] = React.useState<"type" | "item" | null>(null);
  const [selectedItem, setSelectedItem] = React.useState<string>("");
  const [date, setDate] = React.useState<Date>(() => new Date());
  const [warehouseQty, setWarehouseQty] = React.useState("");
  const [storeQty, setStoreQty] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const visibleItemOptions =
    returnType === "Sales Return" ? salesReturnItemOptions : itemOptions;

  React.useEffect(() => {
    if (
      visibleItemOptions.length > 0 &&
      !visibleItemOptions.some((item) => item.name === selectedItem)
    ) {
      setSelectedItem(visibleItemOptions[0].name);
    }
  }, [selectedItem, visibleItemOptions]);

  function handleRecordReturn() {
    setError(null);
    if (returnType === "Sales Return" && salesReturnOrders.length === 0) {
      setError("Submit the final order before recording a sales return.");
      return;
    }
    if (!selectedItem) {
      setError("Please select an item.");
      return;
    }
    const wh = Number(warehouseQty) || 0;
    const st = Number(storeQty) || 0;
    if (wh < 0 || st < 0 || wh + st <= 0) {
      setError(`Enter a valid return quantity for ${facilities.Warehouse.name} or ${facilities.Store.name}.`);
      return;
    }
    const matchedStoreItem = storeItems.find(
      (it) => it.itemName === selectedItem || it.id === selectedItem
    );
    const targetItemId = matchedStoreItem?.id ?? selectedItem;
    const formattedDate = date.toISOString().slice(0, 10);

    const sources =
      returnType === "Sales Return"
        ? salesReturnOrders
            .filter(
              (order) =>
                (order.items ?? []).some(
                  (line) =>
                    line.itemId === targetItemId &&
                    returnableFinalOrderQty(line, deliveryChallans) > 0
                )
            )
            .map((order) => ({
              sourceType: "Final Order" as const,
              sourceId: order.id,
              capacity: (order.items ?? [])
                .filter((line) => line.itemId === targetItemId)
                .reduce(
                  (sum, line) =>
                    sum + returnableFinalOrderQty(line, deliveryChallans),
                  0
                ),
              createdAt: order.createdAt,
              date: order.date,
            }))
        : [
            ...deliveryChallans
              .filter(
                (dc) =>
                  dc.status !== "Cancelled" &&
                  (!salesOrderId || dc.salesOrderId === salesOrderId)
              )
              .map((dc) => ({
                sourceType: "DC" as const,
                sourceId: dc.id,
                capacity: dc.items
                  .filter((line) => line.itemId === targetItemId)
                  .reduce(
                    (sum, line) =>
                      sum +
                      Math.max(0, line.qty - line.returnedQty - line.billedQty),
                    0
                  ) + returnableServiceAccessoryQty(dc, targetItemId),
                createdAt: dc.createdAt,
                date: dc.date,
              })),
            ...samples
              .filter((sample) => !salesOrderId || sample.salesOrderId === salesOrderId)
              .map((sample) => ({
                sourceType: "Sample" as const,
                sourceId: sample.id,
                capacity: sample.items
                  .filter((line) => line.itemId === targetItemId)
                  .reduce(
                    (sum, line) =>
                      sum +
                      Math.max(0, line.qty - line.returnedQty - line.convertedQty - (line.finalOrderQty ?? 0)),
                    0
                  ) + returnableServiceAccessoryQty(sample, targetItemId),
                createdAt: sample.createdAt,
                date: sample.issueDate,
              })),
          ]
            .filter((source) => source.capacity > 0)
            .sort((a, b) => {
              if (a.createdAt && b.createdAt) {
                return a.createdAt.localeCompare(b.createdAt);
              }
              return (
                a.date.localeCompare(b.date) ||
                a.sourceId.localeCompare(b.sourceId, undefined, { numeric: true })
              );
            });
    const eligibleQty = sources.reduce((sum, source) => sum + source.capacity, 0);
    const requestedQty = wh + st;
    if (requestedQty > eligibleQty) {
      setError(
        returnType === "Sales Return"
          ? `Cannot return ${requestedQty} ${selectedItem}; only ${eligibleQty} billed units remain available for return.`
          : `Cannot return ${requestedQty} ${selectedItem}; only ${eligibleQty} unbilled units remain.`
      );
      return;
    }

    let remainingWarehouse = wh;
    let remainingStore = st;
    const allocations: {
      sourceType: "DC" | "Sample" | "Final Order";
      sourceId: string;
      itemId: string;
      warehouseQty: number;
      storeQty: number;
    }[] = [];
    for (const source of sources) {
      const allocatedWarehouse = Math.min(remainingWarehouse, source.capacity);
      remainingWarehouse -= allocatedWarehouse;
      const allocatedStore = Math.min(
        remainingStore,
        source.capacity - allocatedWarehouse
      );
      remainingStore -= allocatedStore;
      if (allocatedWarehouse + allocatedStore > 0) {
        allocations.push({
          sourceType: source.sourceType,
          sourceId: source.sourceId,
          itemId: targetItemId,
          warehouseQty: allocatedWarehouse,
          storeQty: allocatedStore,
        });
      }
      if (remainingWarehouse + remainingStore === 0) break;
    }

    const result = returnItemsAcrossSources({
      type: returnType,
      date: formattedDate,
      remarks: `${returnType} (${stage})`,
      allocations,
    });
    if (result.error) {
      setError(result.error);
      return;
    }

    setWarehouseQty("");
    setStoreQty("");
  }

  return (
    <div
      className={`space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md ${
        openSelect ? "pb-14" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Record Return</h3>
          <Badge variant="outline" className="text-[10px]">
            {stage}
          </Badge>
        </div>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close Record Return"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-[150px]">Type</TableHead>
              <TableHead className="w-[160px]">Date</TableHead>
              <TableHead className="min-w-[200px]">Item Name</TableHead>
              <TableHead className="w-[120px]">{facilities.Warehouse.name}</TableHead>
              <TableHead className="w-[120px]">{facilities.Store.name}</TableHead>
              <TableHead className="w-[90px] text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="border-border/60 bg-white/[0.03] hover:bg-white/[0.04]">
              <TableCell>
                <Select
                  value={returnType}
                  open={openSelect === "type"}
                  onOpenChange={(open) =>
                    setOpenSelect(open ? "type" : null)
                  }
                  onValueChange={(v) => {
                    if (v) setReturnType(v as ReturnType);
                  }}
                >
                  <SelectTrigger className="h-8 w-full border-border/60 bg-background/40 text-xs">
                    <SelectValue>
                      {(val) =>
                        val === "Material Return" ? (
                          <span className="flex items-center gap-1.5">
                            <ArrowDownLeft className="h-3.5 w-3.5 text-[#40c057]" />
                            Material Return
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5">
                            <ArrowDownLeft className="h-3.5 w-3.5 text-amber-500" />
                            Sales Return
                          </span>
                        )
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false} align="start" className="min-w-44">
                    <SelectItem value="Material Return">
                      <span className="flex items-center gap-1.5">
                        <ArrowDownLeft className="h-3.5 w-3.5 text-[#40c057]" />
                        Material Return
                      </span>
                    </SelectItem>
                    <SelectItem value="Sales Return">
                      <span className="flex items-center gap-1.5">
                        <ArrowDownLeft className="h-3.5 w-3.5 text-amber-500" />
                        Sales Return
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>
                <DateCellPicker date={date} onChange={setDate} />
              </TableCell>
              <TableCell>
                <Select
                  value={selectedItem}
                  open={openSelect === "item"}
                  onOpenChange={(open) =>
                    setOpenSelect(open ? "item" : null)
                  }
                  onValueChange={(v) => {
                    if (v) setSelectedItem(v);
                  }}
                >
                  <SelectTrigger className="h-8 w-full border-border/60 bg-background/40 text-xs">
                    <SelectValue placeholder="Select item" />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {visibleItemOptions.map((it) => (
                      <SelectItem key={it.name} value={it.name}>
                        {it.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={warehouseQty}
                  onChange={(e) => setWarehouseQty(e.target.value)}
                  placeholder="0"
                  className="h-8 border-border/60 bg-background/40 text-xs tabular-nums"
                />
              </TableCell>
              <TableCell>
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={storeQty}
                  onChange={(e) => setStoreQty(e.target.value)}
                  placeholder="0"
                  className="h-8 border-border/60 bg-background/40 text-xs tabular-nums"
                />
              </TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleRecordReturn}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
