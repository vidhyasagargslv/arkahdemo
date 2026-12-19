"use client";

import { useState } from "react";
import { ChevronDown, Store, Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCrmStore } from "@/lib/crm-store";
import type { Item } from "@/lib/items-data";
import { isMockQuotationItemId } from "@/lib/quotations-data";

const mockAccessoryHighlight = "!border-destructive !ring-2 !ring-destructive/40";

export type AccessoryQuantities = Record<string, string | number>;

export interface StockDemandRow {
  itemId: string;
  quantity: number;
  accessoryQuantities?: AccessoryQuantities;
}

export function aggregateStockDemand(rows: StockDemandRow[], items: Item[]) {
  const catalog = new Map(items.map((item) => [item.id, item]));
  const demand: Record<string, number> = {};
  const add = (itemId: string, quantity: number) => {
    const item = catalog.get(itemId);
    if (!item || item.maintainStock === false || !Number.isFinite(quantity) || quantity <= 0) return;
    demand[itemId] = (demand[itemId] ?? 0) + quantity;
  };

  for (const row of rows) {
    const item = catalog.get(row.itemId);
    if (!item) continue;
    if (item.maintainStock === false) {
      for (const [accessoryId, rawQuantity] of Object.entries(row.accessoryQuantities ?? {})) {
        add(accessoryId, Number(rawQuantity));
      }
    } else {
      add(row.itemId, row.quantity);
    }
  }

  return demand;
}

// Previously saved accessory allocations remain visible for historical orders.
export function SavedAccessoriesPopover({ quantities, highlightMockAccessories = false }: {
  quantities: AccessoryQuantities;
  highlightMockAccessories?: boolean;
}) {
  const { items } = useCrmStore();
  const selected = Object.entries(quantities);
  const hasMockAccessories = highlightMockAccessories && selected.some(([id]) => isMockQuotationItemId(id));

  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" className={`w-full justify-between ${hasMockAccessories ? mockAccessoryHighlight : ""}`} />}>
        Accessories ({selected.length})
        <ChevronDown aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
        <p className="text-xs font-semibold">Saved accessories</p>
        <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
          {selected.map(([id, qty]) => {
            const item = items.find((candidate) => candidate.id === id);
            const showConversionError = highlightMockAccessories && isMockQuotationItemId(id);
            return (
              <li key={id} className={`grid grid-cols-[minmax(0,1fr)_4rem_3rem] items-center gap-2 rounded-md border border-border/60 px-2 py-1 text-xs ${showConversionError ? mockAccessoryHighlight : ""}`}>
                <span className="min-w-0 break-words">
                  {item?.itemName ?? id}
                  {showConversionError && <span className="block text-destructive">Conversion required</span>}
                </span>
                <span className="text-right tabular-nums">{qty}</span>
                <span className="text-muted-foreground">{item?.uom}</span>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function AccessoryStockPopover({ quantities, field, aggregateDemandByItem, demandBreakdown, rowShortages }: {
  quantities: AccessoryQuantities;
  field: "available" | "shortage";
  aggregateDemandByItem?: Record<string, number>;
  rowShortages?: Record<string, number>;
  demandBreakdown?: Record<string, { label: string; quantity: number }[]>;
}) {
  const { facilities, items, warehouseStockByItem, storeStockByItem } = useCrmStore();
  const [search, setSearch] = useState("");
  const accessoryStock = Object.entries(quantities).flatMap(([id, qty]) => {
    const item = items.find((candidate) => candidate.id === id);
    if (!item || item.maintainStock === false) return [];
    const requested = Math.max(0, Number(qty) || 0);
    const warehouse = warehouseStockByItem[id] ?? 0;
    const store = storeStockByItem[id] ?? 0;
    const available = warehouse + store;
    const totalRequested = aggregateDemandByItem?.[id] ?? requested;
    return [{ item, warehouse, store, available, totalRequested, shortage: Math.max(0, totalRequested - available) }];
  });
  const accessoryTotals = new Map<string, { available: number; shortage: number }>();
  for (const { item, available, shortage } of accessoryStock) {
    const totals = accessoryTotals.get(item.uom) ?? { available: 0, shortage: 0 };
    totals.available += available;
    totals.shortage += shortage;
    accessoryTotals.set(item.uom, totals);
  }
  if (!accessoryStock.length) return "—";
  const totalAvailable = accessoryStock.reduce((total, { available }) => total + available, 0);
  const totalShortage = accessoryStock.reduce((total, { shortage }) => total + shortage, 0);

  const displayedShortage = rowShortages
    ? accessoryStock.reduce((total, { item }) => total + (rowShortages[item.id] ?? 0), 0)
    : totalShortage;
  const hasSharedShortage = accessoryStock.some(({ item, shortage }) =>
    shortage > 0 && (demandBreakdown?.[item.id]?.length ?? 0) > 1
  );

  const query = search.trim().toLowerCase();
  const visibleAccessories = accessoryStock.filter(({ item }) =>
    [item.itemName, item.itemCode, item.id].some((value) => value?.toLowerCase().includes(query))
  );
  const searchField = (
    <Input type="search" aria-label="Search accessories" placeholder="Search accessories…"
      value={search} onChange={(event) => setSearch(event.target.value)} className="mt-2 h-8 text-xs" />
  );

  return field === "available" ? (
    <Popover onOpenChange={(open) => { if (!open) setSearch(""); }}>
      <PopoverTrigger render={<button type="button" className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#15803D] hover:bg-[#BBF7D0] dark:bg-[#2f9e44]/20 dark:text-[#40c057] dark:hover:bg-[#2f9e44]/30" />}>
        {totalAvailable.toLocaleString("en-IN")}
        <ChevronDown className="size-3" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="center" className="w-80 max-w-[calc(100vw-2rem)] bg-white p-3 shadow-xl dark:bg-zinc-950">
        <p className="text-xs font-semibold">Available Stock</p>
        {searchField}
        <ul className="mt-2 max-h-[min(14rem,35dvh)] divide-y divide-border/40 overflow-y-auto text-xs">
          {!visibleAccessories.length && <li className="py-2 text-muted-foreground">No matching accessories.</li>}
          {visibleAccessories.map(({ item, warehouse, store, available }) => (
            <li key={item.id} className="py-2">
              <details className="space-y-1.5">
                <summary className="cursor-pointer font-medium">{item.itemName} · {available} {item.uom}</summary>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Warehouse className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {facilities.Warehouse.name}
                </span>
                <span className="shrink-0 tabular-nums">{warehouse} {item.uom}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <Store className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  {facilities.Store.name}
                </span>
                <span className="shrink-0 tabular-nums">{store} {item.uom}</span>
              </div>
              </details>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/40 pt-2 text-xs font-semibold">
          <span>Total Available</span>
          <span className="text-right tabular-nums">
            {Array.from(accessoryTotals, ([uom, totals]) =>
              `${totals.available.toLocaleString("en-IN")} ${uom}`
            ).join(" · ")}
          </span>
        </div>
      </PopoverContent>
    </Popover>
  ) : (
    <Popover onOpenChange={(open) => { if (!open) setSearch(""); }}>
      <PopoverTrigger render={<button type="button" className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 ${displayedShortage > 0
        ? "bg-destructive/15 font-semibold text-destructive hover:bg-destructive/25"
        : "text-muted-foreground hover:bg-muted"}`} />}>
        {displayedShortage.toLocaleString("en-IN")}
        <ChevronDown className="size-3" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="center" className="w-80 max-w-[calc(100vw-2rem)] bg-white p-3 shadow-xl dark:bg-zinc-950">
        <p className="text-xs font-semibold">{hasSharedShortage ? "Shared shortage" : "Accessory Shortage"}</p>
        {searchField}
        <ul className="mt-2 max-h-[min(14rem,35dvh)] divide-y divide-border/40 overflow-y-auto text-xs">
          {!visibleAccessories.length && <li className="py-2 text-muted-foreground">No matching accessories.</li>}
          {visibleAccessories.map(({ item, shortage, available, totalRequested }) => (
            hasSharedShortage ? (
              <li key={item.id} className="space-y-1 py-2">
                <details className="space-y-1">
                  <summary className="cursor-pointer font-semibold">{item.itemName} · {rowShortages ? rowShortages[item.id] ?? 0 : shortage} {item.uom}</summary>
                <dl className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1 tabular-nums">
                  {demandBreakdown?.[item.id]?.map(({ label, quantity }, index) => (
                    <div key={index} className="contents"><dt>{label}</dt><dd>{quantity}</dd></div>
                  ))}
                  <dt>Total pending</dt><dd>{totalRequested}</dd>
                  <dt>Stock available</dt><dd>{available}</dd>
                  <dt className="font-semibold">Shortage for this order</dt><dd className="font-semibold">{shortage}</dd>
                </dl>
                </details>
              </li>
            ) : (
            <li key={item.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>{item.itemName}</span>
              <span className={`shrink-0 tabular-nums ${shortage > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                {shortage} {item.uom}
              </span>
            </li>
          )))}
        </ul>
        {!hasSharedShortage && <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/40 pt-2 text-xs font-semibold">
          <span>Total Shortage</span>
          <span className="text-right tabular-nums">
            {Array.from(accessoryTotals, ([uom, totals]) =>
              `${totals.shortage.toLocaleString("en-IN")} ${uom}`
            ).join(" · ")}
          </span>
        </div>}
      </PopoverContent>
    </Popover>
  );
}
