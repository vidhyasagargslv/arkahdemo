"use client";

import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCrmStore } from "@/lib/crm-store";
import { getServiceAccessoryError, updateRegularSlipSplit, validateUomQuantity, type RegularSlip, type FinalOrderLineItem } from "@/lib/sales-lifecycle-engine";
import { cn } from "@/lib/utils";
import { ServiceAccessories } from "./service-accessories";
import { SlipQuantityInput } from "./slip-quantity-input";
import { STATUS_TONE } from "@/lib/status-styles";

export function RegularSlipEditor({ slip, isSubmitted, billingItems, onChange, onReview, onClose, inDialog = false }: {
  slip: RegularSlip;
  isSubmitted: boolean;
  inDialog?: boolean;
  billingItems?: FinalOrderLineItem[];
  onChange: (slip: RegularSlip) => void;
  onReview: () => void;
  onClose: () => void;
}) {
  const { items, facilities, warehouseStockByItem, storeStockByItem } = useCrmStore();
  const partialBilling = !isSubmitted && Boolean(slip.requestedItems);
  const expressBilling = !isSubmitted && !slip.requestedItems;
  const invalidAccessoryChoice = slip.services?.some((service) => getServiceAccessoryError(service));
  const hasIssuedSlips = Boolean(slip.selectedSlips?.dcIds.length || slip.selectedSlips?.sampleIds.length);
  const needsQuantity = partialBilling && !slip.lines.some((line) => line.warehouseQty + line.storeQty > 0) &&
    (slip.lines.length > 0 || (!slip.services?.length && !hasIssuedSlips));
  const incompleteSplit = expressBilling && slip.lines.some((line) =>
    Math.abs(line.warehouseQty + line.storeQty - line.qty) > 1e-8
  );
  const remainingWarehouse = { ...warehouseStockByItem };
  const remainingStore = { ...storeStockByItem };
  const rows = slip.lines.map((line) => {
    const item = items.find((candidate) => candidate.id === line.itemId);
    const parent = items.find((candidate) => candidate.id === line.parentItemId);
    const availableWarehouse = remainingWarehouse[line.itemId] ?? 0;
    const availableStore = remainingStore[line.itemId] ?? 0;
    remainingWarehouse[line.itemId] = availableWarehouse - line.warehouseQty;
    remainingStore[line.itemId] = availableStore - line.storeQty;
    const error = [line.warehouseQty, line.storeQty].some((qty) =>
      qty !== 0 && validateUomQuantity(qty, item?.uom ?? "PCS")
    ) ? "Enter valid quantities for both locations."
      : line.warehouseQty > availableWarehouse + 1e-8 || line.storeQty > availableStore + 1e-8
        ? "This split exceeds available stock."
        : partialBilling && line.warehouseQty + line.storeQty > line.qty + 1e-8
          ? "Total exceeds pending quantity."
          : null;
    return { line, item, parent, availableWarehouse, availableStore, error };
  });

  function changeSplit(index: number, field: "warehouseQty" | "storeQty", value: number) {
    onChange({
      ...slip,
      lines: slip.lines.map((row, rowIndex) => rowIndex === index
        ? updateRegularSlipSplit(row, field, value, expressBilling)
        : row),
    });
  }

  function removeLine(index: number) {
    const removed = slip.lines[index];
    const lines = slip.lines.filter((_, rowIndex) => rowIndex !== index);
    const itemStillSelected = lines.some((line) => !line.parentItemId && line.itemId === removed.itemId);
    onChange({
      ...slip,
      lines,
      requestedItems: slip.requestedItems?.filter((item) =>
        removed.parentItemId || itemStillSelected || item.itemId !== removed.itemId),
    });
  }

  return (
    <section className={cn("min-w-0 space-y-4 p-5", !inDialog && "rounded-lg border border-border/60 bg-background/35 backdrop-blur-md")}>
      <div className={cn("flex flex-wrap items-center gap-2 border-b border-border/50 pb-3", inDialog && "pr-8")}>
        <h3 className="text-sm font-semibold">{isSubmitted ? slip.id : "New REG"}</h3>
        <Badge className={STATUS_TONE.indigo}>Regular Slip</Badge>
        <StatusBadge status={isSubmitted ? "Billed" : "Open"} compact className="inline-flex h-5 !py-0" />
      </div>
      {!isSubmitted && hasIssuedSlips && (
        <p className="text-xs text-muted-foreground">
          Selected issued slips will be included in Review Billing without deducting their stock again.
        </p>
      )}
      {(billingItems ?? []).filter((line) => line.nonStock && !slip.services?.some((service) => service.itemId === line.itemId)).map((line) => (
        <p key={line.itemId} className="text-xs font-medium">{line.itemName ?? line.itemId} · Service</p>
      ))}
      {rows.length || slip.services?.length ? (
        <div className="overflow-x-auto rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow className="border-border/60 hover:bg-transparent">
                <TableHead className="w-10"><span className="sr-only">Row</span></TableHead>
                <TableHead className="w-56">Item Name</TableHead>
                <TableHead className="w-28 text-center">{isSubmitted ? "Issued" : "To Issue"}</TableHead>
                <TableHead className="w-32 text-center">{facilities.Warehouse.name}</TableHead>
                <TableHead className="w-32 text-center">{facilities.Store.name}</TableHead>
                {!isSubmitted && <TableHead className="w-12 text-center" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ line, item, parent, availableWarehouse, availableStore, error }, index) => (
                <TableRow key={index} className="border-border/60">
                  <TableCell className="text-center text-xs tabular-nums text-muted-foreground">{index + 1}</TableCell>
                  <TableCell className="whitespace-normal text-xs font-medium">
                    {item?.itemName ?? line.itemId}{item?.uom && <span className="font-normal text-muted-foreground"> · {item.uom}</span>}
                    {parent && <p className="text-xs text-muted-foreground">Accessory for {parent.itemName}</p>}
                    {!isSubmitted && error && <p role="alert" className="text-xs text-destructive">{error}</p>}
                  </TableCell>
                  <TableCell className="text-center text-xs font-medium tabular-nums">
                    {partialBilling ? Number((line.warehouseQty + line.storeQty).toFixed(10)) : line.qty}
                    {partialBilling && <p className="text-[10px] text-muted-foreground">Pending: {line.qty}</p>}
                  </TableCell>
                  {([
                    ["warehouseQty", facilities.Warehouse.name, availableWarehouse],
                    ["storeQty", facilities.Store.name, availableStore],
                  ] as const).map(([field, name, available]) => (
                    <TableCell key={field} className="text-center text-xs tabular-nums">
                      {isSubmitted ? line[field] : (
                        <div className="flex flex-col items-center gap-1">
                          <SlipQuantityInput
                            min={0}
                            max={partialBilling ? Math.max(0, Math.min(available, line.qty - line[field === "warehouseQty" ? "storeQty" : "warehouseQty"])) : line.qty}
                            step={validateUomQuantity(0.5, item?.uom ?? "PCS") ? 1 : "any"}
                            aria-label={`${name} quantity for ${item?.itemName ?? line.itemId}`}
                            value={line[field]}
                            onQuantityChange={(value) => changeSplit(index, field, value)}
                            className={cn(
                              "h-7 w-20 text-right text-xs tabular-nums focus-visible:ring-indigo-500/50",
                              line[field] < 0 || line[field] > available + 1e-8
                                ? "border-destructive focus-visible:border-destructive"
                                : "border-indigo-500/40 bg-indigo-500/5 focus-visible:border-indigo-500"
                            )}
                          />
                          <span className="text-[10px] text-muted-foreground">Avail: {Math.max(0, available).toLocaleString("en-IN")}</span>
                        </div>
                      )}
                    </TableCell>
                  ))}
                  {!isSubmitted && (
                    <TableCell className="text-center">
                      {partialBilling && (
                        <Button type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-destructive"
                          aria-label={`Remove ${item?.itemName ?? line.itemId}`} onClick={() => removeLine(index)}>
                          <X className="size-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              <ServiceAccessories
                services={slip.services ?? []}
                layout="regular"
                onChange={isSubmitted ? undefined : (services) => onChange({ ...slip, services })}
                onRemoveService={partialBilling ? (itemId) => onChange({
                  ...slip,
                  services: (slip.services ?? []).filter((service) => service.itemId !== itemId),
                  requestedItems: slip.requestedItems?.filter((item) => item.itemId !== itemId),
                  lines: slip.lines.filter((line) => line.parentItemId !== itemId),
                }) : undefined}
              />
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No new stock deductions are needed for this billing.</p>
      )}
      {expressBilling && slip.lines.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Enter a quantity for either facility. Express Bill fills the remaining quantity in the other facility.
        </p>
      )}
      {!isSubmitted && needsQuantity && slip.lines.length > 0 && (
        <p className="text-xs text-muted-foreground">Enter how many units to issue from each facility. Leave unused facilities blank.</p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={onClose}>
          Close
        </Button>
        {!isSubmitted && (
          <Button variant="saveSubmit" type="button" size="sm" className="h-8 text-xs" onClick={onReview} disabled={invalidAccessoryChoice || incompleteSplit || needsQuantity || rows.some((row) => row.error)}>
            Review Billing
          </Button>
        )}
      </div>
    </section>
  );
}
