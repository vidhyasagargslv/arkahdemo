"use client";

import { SavedAccessoriesPopover, AccessoryStockPopover, aggregateStockDemand } from "./accessory-popovers";
import * as React from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Plus,
  Store,
  Warehouse,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
import { useCrmStore } from "@/lib/crm-store";
import { formatCurrency } from "@/lib/format";
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";

export interface QuotationItemRow {
  id: string;
  item: string;
  accessoryItemIds?: string[];
  accessoryQuantities?: Record<string, string>;
  qty: string;
  price: string;
  remarks: string;
  splitName: string;
  splitQty: string;
}

export function QuotationItemsEditor({
  rows,
  onChangeRows,
  terms,
  onTermsChange,
  invalidItemIds = [],
  highlightMockAccessories = false,
  onCreateMockItem,
  enableSplit,
  onEnableSplitChange,
}: {
  rows: QuotationItemRow[];
  onChangeRows: React.Dispatch<React.SetStateAction<QuotationItemRow[]>>;
  terms: string;
  onTermsChange: (terms: string) => void;
  invalidItemIds?: string[];
  highlightMockAccessories?: boolean;
  onCreateMockItem: (rowId: string, accessory?: boolean) => void;
  enableSplit: boolean;
  onEnableSplitChange: (enabled: boolean) => void;
}) {
  const { facilities, items, warehouseStockByItem, storeStockByItem } = useCrmStore();
  const [activeSplitIdx, setActiveSplitIdx] = React.useState(0);
  const aggregateDemandByItem = React.useMemo(() => aggregateStockDemand(
    rows.flatMap((row, idx) => {
      if (!row.item) return [];
      const item = items.find((candidate) => candidate.id === row.item);
      const isContinuation = item?.maintainStock !== false && enableSplit && idx > 0 &&
        rows[idx - 1].item === row.item;
      if (isContinuation) return [];
      return [{
        itemId: row.item,
        quantity: item?.maintainStock === false ? 0 : Number(row.qty) || 0,
        accessoryQuantities: item?.maintainStock === false
          ? Object.fromEntries((row.accessoryItemIds ?? []).map((id) => [
            id,
            row.accessoryQuantities?.[id] ?? "1",
          ]))
          : undefined,
      }];
    }),
    items
  ), [rows, items, enableSplit]);

  const splitGroups = React.useMemo(() => {
    if (!enableSplit) return [];
    const map = new Map<string, QuotationItemRow[]>();
    rows.forEach((r, idx) => {
      if (!r.item && !r.splitName.trim()) return;
      const isContinuation =
        idx > 0 && Boolean(r.item) && rows[idx - 1].item === r.item;
      if (isContinuation && !r.splitName.trim()) return;
      const key = isContinuation ? r.splitName.trim() : "Combined";
      const list = map.get(key) ?? [];
      list.push(r);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [enableSplit, rows]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Checkbox
              id="enable-split"
              checked={enableSplit}
              onCheckedChange={(checked) => onEnableSplitChange(checked === true)}
            />
            <Label htmlFor="enable-split" className="cursor-pointer text-sm">
              Enable Split
            </Label>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="w-10 text-center" />
                <TableHead className="min-w-[165px]">Item</TableHead>
                <TableHead className="w-16">Qty</TableHead>
                <TableHead className="w-14">UOM</TableHead>
                <TableHead className="w-22">Price</TableHead>
                <TableHead className="w-24 pr-4 text-right">Amount</TableHead>
                <TableHead className="w-24 text-center">Available</TableHead>
                <TableHead className="w-20 text-center">Shortage</TableHead>
                {enableSplit ? (
                  <>
                    <TableHead className="min-w-[130px]">
                      Remarks / Split Name
                    </TableHead>
                    <TableHead className="w-20">Split Qty</TableHead>
                  </>
                ) : (
                  <TableHead className="min-w-[140px]">Remarks</TableHead>
                )}
                <TableHead className="w-20 text-center" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, idx) => {
                const matched = items.find((it) => it.id === row.item);
                const nonStock = matched?.maintainStock === false;
                const accessoryQuantities = Object.fromEntries((row.accessoryItemIds ?? []).map((id) => [
                  id, row.accessoryQuantities?.[id] ?? "1",
                ]));
                const isContinuation =
                  !nonStock && enableSplit &&
                  idx > 0 &&
                  Boolean(row.item) &&
                  rows[idx - 1].item === row.item;
                return (
                  <TableRow
                    key={row.id}
                    className={
                      isContinuation
                        ? "border-border/30 bg-foreground/[0.015] dark:bg-white/[0.015]"
                        : "border-border/60"
                    }
                  >
                    <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                      {isContinuation ? "" : idx + 1}
                    </TableCell>
                    <TableCell>
                      {isContinuation ? (
                        <span className="pl-3 text-xs text-muted-foreground">
                          ↳ Split
                        </span>
                      ) : (
                        <ItemCombobox
                          value={row.item}
                          includeMockItems
                          className={`h-7 text-xs [&_input]:text-xs ${invalidItemIds.includes(row.id) ? "!border-destructive !ring-2 !ring-destructive/40" : ""}`}
                          excludeIds={rows
                            .filter((r) => r.id !== row.id && r.item)
                            .map((r) => r.item)}
                          onValueChange={(val) =>
                            onChangeRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id ? { ...r, item: val, accessoryItemIds: undefined, accessoryQuantities: undefined } : r
                              )
                            )
                          }
                          onCreateMockItem={() => onCreateMockItem(row.id)}
                        />
                      )}
                    </TableCell>
                    {nonStock ? (
                      Object.keys(accessoryQuantities).length > 0 ? (
                        <TableCell colSpan={2}>
                          <SavedAccessoriesPopover
                            quantities={accessoryQuantities}
                            highlightMockAccessories={highlightMockAccessories}
                          />
                        </TableCell>
                      ) : (
                        <>
                          <TableCell className="text-xs text-muted-foreground">—</TableCell>
                          <TableCell className="text-xs text-muted-foreground">—</TableCell>
                        </>
                      )
                    ) : (
                      <>
                        <TableCell>
                          {isContinuation ? null : (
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
                        <TableCell className="text-xs text-muted-foreground">
                          {isContinuation ? "" : matched?.uom ?? "—"}
                        </TableCell>
                      </>
                    )}
                    <TableCell>
                      {isContinuation ? null : (
                        <div className="space-y-0.5">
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
                          {matched?.dlp !== undefined &&
                            matched.dlp > 0 &&
                            row.price.trim() !== "" &&
                            Number(row.price) < matched.dlp && (
                              <p className="text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                Below DLP ({formatCurrency(matched.dlp)})
                              </p>
                            )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right text-xs font-medium tabular-nums">
                      {row.price && !Number.isNaN(Number(row.price))
                        ? formatCurrency(
                            (Number(
                              nonStock ? "1" : isContinuation ? row.splitQty || "0" : row.qty
                            ) || 0) * (Number(row.price) || 0)
                          )
                        : "—"}
                    </TableCell>
                    <TableCell className="text-center text-xs tabular-nums">
                      {nonStock ? (
                        <AccessoryStockPopover quantities={accessoryQuantities} field="available" />
                      ) : row.item && !nonStock ? (
                        (() => {
                          const stock = {
                            warehouse: warehouseStockByItem[row.item] ?? 0,
                            store: storeStockByItem[row.item] ?? 0,
                          };
                          const total = stock.warehouse + stock.store;
                          const uomLabel =
                            items.find((it) => it.id === row.item)?.uom ?? "—";
                          return (
                            <Popover>
                              <PopoverTrigger
                                render={
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#15803D] transition-colors hover:bg-[#BBF7D0] dark:bg-[#2f9e44]/20 dark:text-[#40c057] dark:hover:bg-[#2f9e44]/30"
                                  />
                                }
                              >
                                {total}
                                <ChevronDown className="h-3 w-3" />
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-64 bg-white p-3 shadow-xl dark:bg-zinc-950"
                                align="center"
                              >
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
                                        {stock.warehouse} {uomLabel}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                      <span className="flex items-center gap-1.5">
                                        <Store className="h-3.5 w-3.5 text-muted-foreground" />
                                        {facilities.Store.name}
                                      </span>
                                      <span className="font-medium tabular-nums">
                                        {stock.store} {uomLabel}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between border-t border-border/40 pt-1.5 font-semibold">
                                      <span>Total Available</span>
                                      <span className="tabular-nums">
                                        {total} {uomLabel}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          );
                        })()
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {nonStock ? (
                        <AccessoryStockPopover quantities={accessoryQuantities} field="shortage" aggregateDemandByItem={aggregateDemandByItem} />
                      ) : row.item && !isContinuation && !nonStock ? (
                        (() => {
                          const stock = {
                            warehouse: warehouseStockByItem[row.item] ?? 0,
                            store: storeStockByItem[row.item] ?? 0,
                          };
                          const total = stock.warehouse + stock.store;
                          const qtyNum = Number(row.qty) || 0;
                          const totalDemand = aggregateDemandByItem[row.item] ?? qtyNum;
                          const shortage = Math.max(0, totalDemand - total);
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
                    {enableSplit ? (
                      isContinuation ? (
                        <>
                          <TableCell>
                            <Input
                              placeholder="e.g. Living Room"
                              value={row.splitName}
                              onChange={(e) =>
                                onChangeRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, splitName: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={1}
                              placeholder="0"
                              value={row.splitQty}
                              onChange={(e) =>
                                onChangeRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, splitQty: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="h-7 w-20 text-xs tabular-nums"
                            />
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>
                            <Input
                              placeholder="Remarks..."
                              value={row.remarks}
                              onChange={(e) =>
                                onChangeRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, remarks: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {(() => {
                              if (!row.item || nonStock) {
                                return (
                                  <span className="text-muted-foreground">—</span>
                                );
                              }
                              const totalQty = Number(row.qty) || 0;
                              const allocated = rows
                                .filter(
                                  (r, rIdx) =>
                                    rIdx > idx &&
                                    r.item === row.item &&
                                    (rIdx === idx + 1 ||
                                      rows
                                        .slice(idx + 1, rIdx + 1)
                                        .every((x) => x.item === row.item))
                                )
                                .reduce(
                                  (sum, r) => sum + (Number(r.splitQty) || 0),
                                  0
                                );
                              const bal = totalQty - allocated;
                              return (
                                <span
                                  className={
                                    bal === 0
                                      ? "font-medium text-[#15803D] dark:text-[#40c057]"
                                      : bal < 0
                                        ? "font-medium text-[#B91C1C] dark:text-[#e24c4c]"
                                        : "font-medium text-[#B54708] dark:text-[#fbbf24]"
                                  }
                                >
                                  Bal: {bal}
                                </span>
                              );
                            })()}
                          </TableCell>
                        </>
                      )
                    ) : (
                      <TableCell>
                        <Input
                          placeholder="Remarks..."
                          value={row.remarks}
                          onChange={(e) =>
                            onChangeRows((prev) =>
                              prev.map((r) =>
                                r.id === row.id
                                  ? { ...r, remarks: e.target.value }
                                  : r
                              )
                            )
                          }
                          className="h-7 text-xs"
                        />
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        {enableSplit && !nonStock && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Add another split for this item"
                            aria-label="Add another split for this item"
                            onClick={() =>
                              onChangeRows((prev) => {
                                const usedQty = prev
                                  .filter((r) => r.item && r.item === row.item)
                                  .reduce(
                                    (sum, r) =>
                                      sum + (Number(r.splitQty || r.qty) || 0),
                                    0
                                  );
                                const remaining = Math.max(
                                  1,
                                  (Number(row.qty) || 0) - usedQty
                                );
                                const nextRow: QuotationItemRow = {
                                  id: `qtn-${Date.now()}`,
                                  item: row.item,
                                  qty: row.qty,
                                  price: row.price,
                                  remarks: "",
                                  splitName: "",
                                  splitQty: String(remaining),
                                };
                                const copy = [...prev];
                                copy.splice(idx + 1, 0, nextRow);
                                return copy;
                              })
                            }
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          >
                            <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                        {idx === rows.length - 1 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Add item"
                            onClick={() =>
                              onChangeRows((prev) => [
                                ...prev,
                                {
                                  id: `qtn-${Date.now()}`,
                                  item: "",
                                  qty: "1",
                                  price: "",
                                  remarks: "",
                                  splitName: "",
                                  splitQty: "",
                                },
                              ])
                            }
                            className={ADD_ROW_ICON_BUTTON_CLASS}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove item"
                          onClick={() =>
                            onChangeRows((prev) =>
                              prev.length > 1
                                ? prev.filter((r) => r.id !== row.id)
                                : [
                                    {
                                      ...row,
                                      item: "",
                                      qty: "1",
                                      price: "",
                                      remarks: "",
                                      splitName: "",
                                      splitQty: "",
                                    },
                                  ]
                            )
                          }
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Split Preview */}
      {enableSplit && splitGroups.length > 0 && (
        <div className="space-y-4 lg:-mr-56">
          <h3 className="text-sm font-semibold">Split Preview</h3>
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="space-y-4">
              {splitGroups
                .filter(([name]) => name === "Combined")
                .map(([groupName, groupRows]) => (
              <div
                key={groupName}
                className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{groupName}</span>
                  <Badge variant="outline" className="text-[11px]">
                    {groupRows.length} item(s)
                  </Badge>
                </div>
                <div className="overflow-x-auto rounded-md border border-border/60">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border/60 hover:bg-transparent">
                        <TableHead className="text-xs">Item</TableHead>
                        <TableHead className="w-16 text-xs">Qty</TableHead>
                        <TableHead className="w-16 text-xs">UOM</TableHead>
                        <TableHead className="w-24 text-right text-xs">
                          Price
                        </TableHead>
                        <TableHead className="w-24 text-right text-xs">
                          Amount
                        </TableHead>
                        <TableHead className="text-xs">Remarks</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupRows.map((r) => {
                        const matched = items.find((it) => it.id === r.item);
                        const qty = matched?.maintainStock === false ? "1" : r.splitQty || r.qty || "1";
                        const priceNum = Number(r.price);
                        return (
                          <TableRow key={r.id} className="border-border/60">
                            <TableCell className="text-xs font-medium">
                              {matched?.itemName ?? "Unselected Item"}
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {matched?.maintainStock === false ? "—" : qty}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {matched?.maintainStock === false ? "—" : matched?.uom ?? "—"}
                            </TableCell>
                            <TableCell className="text-right text-xs tabular-nums">
                              {r.price && !Number.isNaN(priceNum)
                                ? formatCurrency(priceNum)
                                : "—"}
                            </TableCell>
                            <TableCell className="pr-4 text-right text-xs font-medium tabular-nums">
                              {r.price && !Number.isNaN(priceNum)
                                ? formatCurrency((Number(qty) || 0) * priceNum)
                                : "—"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {r.remarks || "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ))}
            </div>
            <div className="relative">
              {(() => {
                const others = splitGroups.filter(
                  ([name]) => name !== "Combined"
                );
                if (others.length === 0) return null;
                const safeIdx = Math.min(activeSplitIdx, others.length - 1);
                return (
                  <div
                    className="relative"
                    style={{
                      marginBottom: `${Math.min(others.length - 1, 3) * 10}px`,
                    }}
                  >
                    {others.map(([groupName, groupRows], i) => {
                      const offset =
                        (i - safeIdx + others.length) % others.length;
                      const isFront = offset === 0;
                      if (offset > 3) return null;
                      return (
                        <div
                          key={groupName}
                          onClick={() => {
                            if (!isFront) setActiveSplitIdx(i);
                          }}
                          style={{
                            zIndex: others.length - offset,
                            transform: `translateY(${offset * 10}px) scale(${1 - offset * 0.025})`,
                          }}
                          className={`space-y-3 overflow-hidden rounded-lg border border-border/60 p-4 backdrop-blur-md transition-all duration-200 ${
                            isFront
                              ? "relative bg-background shadow-lg"
                              : "pointer-events-auto absolute inset-0 cursor-pointer bg-background shadow-md"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold">
                                {groupName}
                              </span>
                              <Badge variant="outline" className="text-[11px]">
                                {groupRows.length} item(s)
                              </Badge>
                            </div>
                            {isFront && others.length > 1 && (
                              <div className="flex items-center gap-1">
                                <span className="mr-1 text-[11px] text-muted-foreground tabular-nums">
                                  {safeIdx + 1}/{others.length}
                                </span>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon"
                                  className="h-7 w-7 border border-foreground/20 dark:border-white/15"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveSplitIdx(
                                      (safeIdx - 1 + others.length) %
                                        others.length
                                    );
                                  }}
                                  aria-label="Previous split"
                                >
                                  <ChevronLeft className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon"
                                  className="h-7 w-7 border border-foreground/20 dark:border-white/15"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveSplitIdx(
                                      (safeIdx + 1) % others.length
                                    );
                                  }}
                                  aria-label="Next split"
                                >
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                          <div
                            className={`overflow-x-auto rounded-md border border-border/60 ${
                              isFront ? "" : "opacity-0"
                            }`}
                          >
                            <Table>
                              <TableHeader>
                                <TableRow className="border-border/60 hover:bg-transparent">
                                  <TableHead className="text-xs">Item</TableHead>
                                  <TableHead className="w-20 text-xs">
                                    Split Qty
                                  </TableHead>
                                  <TableHead className="w-16 text-xs">
                                    UOM
                                  </TableHead>
                                  <TableHead className="w-24 text-right text-xs">
                                    Price
                                  </TableHead>
                                  <TableHead className="w-24 text-right text-xs">
                                    Amount
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {groupRows.map((r) => {
                                  const matched = items.find(
                                    (it) => it.id === r.item
                                  );
                                  const qty = matched?.maintainStock === false ? "1" : r.splitQty || r.qty || "1";
                                  const priceNum = Number(r.price);
                                  return (
                                    <TableRow
                                      key={r.id}
                                      className="border-border/60"
                                    >
                                      <TableCell className="text-xs font-medium">
                                        {matched?.itemName ?? "Unselected Item"}
                                      </TableCell>
                                      <TableCell className="text-xs tabular-nums">
                                        {matched?.maintainStock === false ? "—" : qty}
                                      </TableCell>
                                      <TableCell className="text-xs text-muted-foreground">
                                        {matched?.maintainStock === false ? "—" : matched?.uom ?? "—"}
                                      </TableCell>
                                      <TableCell className="text-right text-xs tabular-nums">
                                        {r.price && !Number.isNaN(priceNum)
                                          ? formatCurrency(priceNum)
                                          : "—"}
                                      </TableCell>
                                      <TableCell className="text-right text-xs font-medium tabular-nums">
                                        {r.price && !Number.isNaN(priceNum)
                                          ? formatCurrency(
                                              (Number(qty) || 0) * priceNum
                                            )
                                          : "—"}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Terms & Conditions */}
      <div className="space-y-2 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
        <Label htmlFor="quotation-terms">Terms &amp; Conditions</Label>
        <Textarea
          id="quotation-terms"
          rows={3}
          placeholder="Enter payment terms, delivery timeline, warranty, or validity..."
          value={terms}
          onChange={(e) => onTermsChange(e.target.value)}
        />
      </div>
    </div>
  );
}
