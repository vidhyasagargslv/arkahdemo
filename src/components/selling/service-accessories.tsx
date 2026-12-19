"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, ChevronsUpDown, Search, X } from "lucide-react";
import type { Item } from "@/lib/items-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCrmStore } from "@/lib/crm-store";
import { getServiceAccessoryError, type SlipServiceItem } from "@/lib/sales-lifecycle-engine";
import { SlipQuantityInput } from "./slip-quantity-input";

function AccessoryPicker({ items, selectedIds, onToggle, required, noAccessoriesUsed, onNoAccessoriesChange }: {
  items: Item[];
  selectedIds: string[];
  onToggle: (id: string, checked: boolean) => void;
  required: boolean;
  noAccessoriesUsed: boolean;
  onNoAccessoriesChange: (checked: boolean) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [expandedNames, setExpandedNames] = React.useState<string[]>([]);
  const groups = new Map<string, Item[]>();
  const query = search.trim().toLowerCase();
  for (const item of new Map(items.map((entry) => [entry.id, entry])).values()) {
    const name = item.itemName.trim().replace(/\s+/g, " ").toLowerCase();
    const group = groups.get(name) ?? [];
    group.push(item);
    groups.set(name, group);
  }
  const visibleGroups = [...groups].filter(([name, group]) =>
    name.includes(query) || group.some((item) => `${item.itemCode} ${item.id}`.toLowerCase().includes(query))
  );

  return (
    <Popover open={open} onOpenChange={(nextOpen) => {
      setOpen(nextOpen);
      if (!nextOpen) setSearch("");
    }}>
      <PopoverTrigger render={<Button type="button" variant="outline" className="h-7 w-fit gap-2 justify-between border-border/60 !bg-background/35 px-2.5 text-xs font-normal" />}>
        <span className={selectedIds.length || noAccessoriesUsed ? "truncate" : "truncate text-muted-foreground"}>
          {noAccessoriesUsed ? "No accessories used" : selectedIds.length ? `Accessories (${selectedIds.length})` : required ? "Tag accessories (required)" : "Tag accessories (optional)"}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search accessories..." aria-label="Search accessories" className="h-8 pl-8 text-xs" />
        </div>
        <div className="max-h-64 space-y-1 overflow-y-auto" role="group" aria-label="Select accessories">
          {required && (
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent">
              <Checkbox checked={noAccessoriesUsed} onCheckedChange={(checked) => onNoAccessoriesChange(checked === true)} />
              <span>No accessories used</span>
            </label>
          )}
          {visibleGroups.map(([name, group]) => {
            const item = group[0];
            if (group.length === 1) {
              return (
                <label key={name} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent">
                  <Checkbox checked={selectedIds.includes(item.id)} onCheckedChange={(checked) => onToggle(item.id, checked === true)} />
                  <span>{item.itemName.trim()}</span>
                </label>
              );
            }
            const expanded = expandedNames.includes(name) || Boolean(query);
            const selectedCount = group.filter((entry) => selectedIds.includes(entry.id)).length;
            return (
              <div key={name}>
                <Button type="button" variant="ghost" className="h-auto w-full justify-between px-2 py-2 font-normal" aria-expanded={expanded}
                  onClick={() => setExpandedNames((current) => current.includes(name) ? current.filter((entry) => entry !== name) : [...current, name])}>
                  <span className="flex items-center gap-2">{expanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}{item.itemName.trim()}</span>
                  {selectedCount > 0 && <span className="text-xs text-muted-foreground">{selectedCount} selected</span>}
                </Button>
                {expanded && group.map((entry) => (
                  <label key={entry.id} className="flex cursor-pointer items-center gap-2 rounded-md py-2 pl-7 pr-2 text-xs hover:bg-accent">
                    <Checkbox checked={selectedIds.includes(entry.id)} onCheckedChange={(checked) => onToggle(entry.id, checked === true)} />
                    <span>{entry.itemCode || "Item"} · {entry.id}</span>
                  </label>
                ))}
              </div>
            );
          })}
          {!visibleGroups.length && <p className="px-2 py-3 text-center text-xs text-muted-foreground">No accessories found.</p>}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
          <span className="text-xs text-muted-foreground">{noAccessoriesUsed ? "No accessories used" : `${selectedIds.length} selected`}</span>
          <Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ServiceAccessories({ services, layout, onChange, onRemoveService }: {
  services: SlipServiceItem[];
  layout: "regular" | "dc" | "sample";
  onChange?: (services: SlipServiceItem[]) => void;
  onRemoveService?: (itemId: string) => void;
}) {
  const { items, stockItems, warehouseStockByItem, storeStockByItem, facilities } = useCrmStore();
  if (!services.length) return null;
  const regular = layout === "regular";
  const requiresAccessories = layout !== "sample";
  const editable = Boolean(onChange);
  const showServiceActions = Boolean(onRemoveService) || (regular && editable);
  const stockedAccessories = stockItems.filter((item) => item.maintainStock !== false && item.itemGroup === "Accessories");
  const columns = editable ? 6 : 5;

  return (
    <>
      {services.map((service, serviceIndex) => {
        const name = items.find((item) => item.id === service.itemId)?.itemName ?? service.itemId;
        const noAccessoriesUsed = requiresAccessories && service.noAccessoriesUsed === true;
        const error = editable && requiresAccessories ? getServiceAccessoryError(service) : undefined;
        const update = (accessories: SlipServiceItem["accessories"], noAccessories = service.noAccessoriesUsed) => {
          onChange?.(services.map((row, index) =>
            index === serviceIndex ? { ...row, accessories, noAccessoriesUsed: noAccessories || undefined } : row));
        };
        return (
          <React.Fragment key={service.itemId}>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableCell colSpan={showServiceActions ? columns - 1 : columns} className="p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <h4 className="text-xs font-semibold">{name} · Service</h4>
                  {editable ? (
                    <AccessoryPicker
                      items={stockedAccessories}
                      required={requiresAccessories}
                      selectedIds={service.accessories.map((accessory) => accessory.itemId)}
                      noAccessoriesUsed={noAccessoriesUsed}
                      onNoAccessoriesChange={(checked) => update(checked ? [] : service.accessories, checked)}
                      onToggle={(itemId, checked) => update(checked
                        ? service.accessories.some((accessory) => accessory.itemId === itemId)
                          ? service.accessories
                          : [...service.accessories, { itemId, warehouseQty: 0, storeQty: 0 }]
                        : service.accessories.filter((accessory) => accessory.itemId !== itemId),
                        checked ? false : service.noAccessoriesUsed)}
                    />
                  ) : !service.accessories.length && (
                    <p className="text-xs text-muted-foreground">{noAccessoriesUsed ? "No accessories used" : "No tagged accessories"}</p>
                  )}
                  {error && <p className="text-xs text-destructive">{error}</p>}
                </div>
              </TableCell>
              {showServiceActions && (
                <TableCell className="text-center">
                  {onRemoveService && (
                    <Button type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-destructive" aria-label={`Remove ${name} service`}
                      onClick={() => onRemoveService(service.itemId)}>
                      <X className="size-3.5" />
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
            {service.accessories.length > 0 && (
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead />
                <TableHead className="pl-6">Accessory Name</TableHead>
                {(regular || editable) && <TableHead className="text-center">{editable ? "To Issue" : "Issued"}</TableHead>}
                <TableHead className="text-center">{facilities.Warehouse.name}</TableHead>
                <TableHead className="text-center">{facilities.Store.name}</TableHead>
                {editable ? <TableHead /> : !regular && (
                  <TableHead className="text-center">{layout === "dc" ? "Issued" : "Total Issue Qty"}</TableHead>
                )}
              </TableRow>
            )}
            {service.accessories.map((accessory, index) => {
              const item = items.find((candidate) => candidate.id === accessory.itemId);
              const total = accessory.warehouseQty + accessory.storeQty;
              const removeButton = editable && (
                <Button type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-destructive" aria-label="Remove accessory"
                  onClick={() => update(service.accessories.filter((_, rowIndex) => rowIndex !== index))}>
                  <X className="size-3.5" />
                </Button>
              );
              return (
                <TableRow key={accessory.itemId} className="border-border/60">
                  <TableCell />
                  <TableCell className="whitespace-normal pl-6 text-xs font-medium">
                    {item?.itemName ?? accessory.itemId} <span className="font-normal text-muted-foreground">· {item?.uom ?? "—"}</span>
                    {!editable && Boolean(accessory.returnedQty) && <span className="block text-muted-foreground">Returned: {accessory.returnedQty}</span>}
                  </TableCell>
                  {(regular || editable) && (
                    <TableCell className="text-center text-xs font-medium tabular-nums">{total}</TableCell>
                  )}
                  {(["warehouseQty", "storeQty"] as const).map((field) => {
                    const warehouse = field === "warehouseQty";
                    const available = (warehouse ? warehouseStockByItem : storeStockByItem)[accessory.itemId] ?? 0;
                    const label = warehouse ? facilities.Warehouse.name : facilities.Store.name;
                    return (
                      <TableCell key={field} className="text-center text-xs tabular-nums">
                        {editable ? (
                          <div className="flex flex-col items-center gap-1">
                            <SlipQuantityInput min={0} max={available} step={item?.uom === "Meter" ? "any" : 1}
                              aria-label={`${label} quantity for ${item?.itemName ?? accessory.itemId} under ${name}`}
                              value={accessory[field]}
                              className={cn("h-7 w-20 text-right text-xs tabular-nums",
                                accessory[field] < 0 || accessory[field] > available
                                  ? "border-destructive"
                                  : regular ? "border-indigo-500/40 bg-indigo-500/5" : "border-blue-500/40 bg-blue-500/5")}
                              onQuantityChange={(value) => update(service.accessories.map((row, rowIndex) =>
                                rowIndex === index ? { ...row, [field]: value } : row))}
                            />
                            <span className="text-[10px] text-muted-foreground tabular-nums">Avail: {available}</span>
                          </div>
                        ) : <span className="font-medium tabular-nums">{accessory[field]}</span>}
                      </TableCell>
                    );
                  })}
                  {!regular && !editable && (
                    <TableCell className="text-center text-xs font-semibold tabular-nums">{total}</TableCell>
                  )}
                  {editable && <TableCell className="text-center">{removeButton}</TableCell>}
                </TableRow>
              );
            })}
          </React.Fragment>
        );
      })}
    </>
  );
}
