"use client";

import * as React from "react";
import { AlertCircle, CalendarDays, X } from "lucide-react";

import { useCrmStore } from "@/lib/crm-store";
import { getServiceAccessoryError, type SlipServiceItem } from "@/lib/sales-lifecycle-engine";
import { ServiceAccessories } from "./service-accessories";

import { Calendar } from "@/components/ui/calendar";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface TransactionCartItem {
  rowId: string;
  itemId?: string;
  itemName: string;
  uom: string;
  pendingQty: number;
  warehouseAvail: number;
  storeAvail: number;
  warehouseQty: string;
  storeQty: string;
  returnedQty?: number;
  convertedQty?: number;
  finalOrderQty?: number;
  service?: SlipServiceItem;
}

interface TransactionCartProps {
  type: "DC Slip" | "Sample Slip";
  mode: "create" | "view";
  inDialog?: boolean;
  slipId?: string;
  slipStatus?: string;
  recordId?: string;
  sampleExpectedReturnDate?: string;
  items: TransactionCartItem[];
  onChangeItems: React.Dispatch<React.SetStateAction<TransactionCartItem[]>>;
  onCancel: () => void;
  onConfirm: (meta?: {
    returnDate?: string;
  }) => void;
  onReviewBilling?: () => void;
}

export function TransactionCart({
  type,
  mode,
  inDialog = false,
  slipId,
  slipStatus,
  recordId,
  sampleExpectedReturnDate,
  items,
  onChangeItems,
  onCancel,
  onConfirm,
  onReviewBilling,
}: TransactionCartProps) {
  const { facilities } = useCrmStore();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [returnDate, setReturnDate] = React.useState("");
  const [datePickerOpen, setDatePickerOpen] = React.useState(false);

  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const isDC = type === "DC Slip";
  const isView = mode === "view";

  React.useEffect(() => {
    if (!isView && !inDialog) {
      containerRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [isView, inDialog]);

  const services = items.flatMap((item) => item.service ? [item.service] : []);
  const hasDirtyChanges =
    !isView &&
    items.some(
      (it) =>
        (Number(it.warehouseQty) || 0) > 0 ||
        (Number(it.storeQty) || 0) > 0
    );

  const rowValidations = items.map((it) => {
    const wh = Number(it.warehouseQty) || 0;
    const st = Number(it.storeQty) || 0;
    const total = wh + st;
    const whError = isView
      ? null
      : wh < 0
        ? "Cannot be negative"
        : wh > it.warehouseAvail
          ? `Max ${it.warehouseAvail}`
          : null;
    const stError = isView
      ? null
      : st < 0
        ? "Cannot be negative"
        : st > it.storeAvail
          ? `Max ${it.storeAvail}`
          : null;
    const pendingError =
      !isView && total > it.pendingQty
        ? `Exceeds pending (${it.pendingQty})`
        : null;
    return {
      wh,
      st,
      total,
      whError,
      stError,
      pendingError,
      hasError: Boolean(whError || stError || pendingError),
    };
  });

  const hasAnyError = rowValidations.some((v) => v.hasError);
  const invalidAccessoryChoice = isDC && services.some((service) => getServiceAccessoryError(service));
  const accessories = services.flatMap((service) => service.accessories);
  const totalWh = rowValidations.reduce((s, v) => s + v.wh, 0) + accessories.reduce((sum, accessory) => sum + accessory.warehouseQty, 0);
  const totalSt = rowValidations.reduce((s, v) => s + v.st, 0) + accessories.reduce((sum, accessory) => sum + accessory.storeQty, 0);
  const totalQty = totalWh + totalSt;

  const canConfirm =
    !isView &&
    items.length > 0 &&
    (totalQty > 0 || services.length > 0) &&
    !hasAnyError &&
    !invalidAccessoryChoice &&
    (isDC || Boolean(returnDate)) &&
    !isSubmitting;

  function handleCancelClick() {
    onCancel();
  }

  function handleConfirmClick() {
    if (!canConfirm) return;
    setIsSubmitting(true);
    try {
      onConfirm(isDC ? undefined : {
        returnDate,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className={`min-w-0 space-y-4 p-5 ${inDialog ? "" : "rounded-lg border border-border/60 bg-background/35 backdrop-blur-md"}`}
    >
      <div className={`flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3 ${inDialog ? "pr-8" : ""}`}>
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">
              {isView
                ? `${slipId ?? type}`
                : isDC
                  ? "New DC"
                  : "New SMP"}
            </h3>
            <StatusBadge
              status={isView ? (slipStatus ?? "Issued") : "Open"}
              compact
              className="inline-flex h-5 !py-0"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {items.length} selected {items.length === 1 ? "item" : "items"} ·{" "}
            {isView
              ? "Viewing recorded stock allocations"
              : `Allocate quantities across ${facilities.Warehouse.name} and ${facilities.Store.name}`}
            {!isDC && isView && sampleExpectedReturnDate
              ? ` · Follow-up: ${sampleExpectedReturnDate}`
              : ""}
          </p>
        </div>

        {!isView && !isDC && (
          <div className="flex flex-wrap items-center gap-2">
              <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                <PopoverTrigger
                  render={<Button type="button" size="sm" variant="outline" aria-label="Sample follow-up date (required)" className="h-7 gap-1.5 text-xs" />}
                >
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {returnDate ? formatDate(returnDate) : "Follow-up date *"}
                </PopoverTrigger>
                <PopoverContent align="end" className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={returnDate ? new Date(`${returnDate}T00:00:00`) : undefined}
                    defaultMonth={returnDate ? new Date(`${returnDate}T00:00:00`) : undefined}
                    onSelect={(date) => {
                      if (!date) return;
                      const year = date.getFullYear();
                      const month = String(date.getMonth() + 1).padStart(2, "0");
                      const day = String(date.getDate()).padStart(2, "0");
                      setReturnDate(`${year}-${month}-${day}`);
                      setDatePickerOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-10 text-center" />
              <TableHead className="w-56 max-w-[240px]">Item Name</TableHead>
              {!isView && (
                <TableHead className="w-28 text-center">
                  To Issue
                </TableHead>
              )}
              <TableHead className="w-32 text-center">{facilities.Warehouse.name}</TableHead>
              <TableHead className="w-32 text-center">{facilities.Store.name}</TableHead>
              {isView && (
                <TableHead className="w-28 text-center">
                  {isDC ? "Issued" : "Total Sample Qty"}
                </TableHead>
              )}
              {!isView && <TableHead className="w-12 text-center" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item, index) => ({ item, validation: rowValidations[index] }))
              .filter(({ item }) => !item.service)
              .map(({ item, validation: v }, idx) => {
              return (
                <TableRow
                  key={item.rowId}
                  className="border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                >
                  <TableCell className="text-center text-xs text-muted-foreground tabular-nums">
                    {idx + 1}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {item.itemName} <span className="font-normal text-muted-foreground">· {item.uom}</span>
                  </TableCell>
                  {!isView && (
                    <TableCell className="text-center text-xs font-medium tabular-nums">
                      {v.total}
                      <p className="text-[10px] text-muted-foreground">Pending: {item.pendingQty}</p>
                      {v.pendingError && <p className="text-[10px] font-normal text-destructive">{v.pendingError}</p>}
                    </TableCell>
                  )}
                  {([
                    ["warehouseQty", facilities.Warehouse.name, item.warehouseAvail, v.whError],
                    ["storeQty", facilities.Store.name, item.storeAvail, v.stError],
                  ] as const).map(([field, location, available, error]) => (
                    <TableCell key={field} className="text-center text-xs tabular-nums">
                      {isView ? (
                        <span className="font-medium">{item[field]}</span>
                      ) : (
                        <div className="flex flex-col items-center gap-1">
                          <Input
                            type="number"
                            min={0}
                            max={available}
                            aria-label={`${location} quantity for ${item.itemName}`}
                            value={item[field]}
                            onChange={(event) => {
                              const value = event.currentTarget.value;
                              onChangeItems((prev) => prev.map((row) =>
                                row.rowId === item.rowId ? { ...row, [field]: value } : row
                              ));
                            }}
                            className={`h-7 w-20 text-right text-xs tabular-nums ${
                              error ? "border-destructive focus-visible:ring-destructive" : "border-blue-500/40 bg-blue-500/5"
                            }`}
                          />
                          <span className="text-[10px] text-muted-foreground tabular-nums">Avail: {available}</span>
                          {error && <span className="text-[10px] text-destructive">{error}</span>}
                        </div>
                      )}
                    </TableCell>
                  ))}
                  {isView && (
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      <div>{v.total}</div>
                      {v.pendingError && (
                        <div className="text-[10px] font-normal text-destructive">
                          {v.pendingError}
                        </div>
                      )}
                    </TableCell>
                  )}
                  {!isView && (
                    <TableCell className="text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove item from transaction"
                        onClick={() =>
                          onChangeItems((prev) =>
                            prev.filter((r) => r.rowId !== item.rowId)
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
            <ServiceAccessories services={services} layout={isDC ? "dc" : "sample"} onChange={isView ? undefined : (next) => onChangeItems((prev) =>
              prev.map((row) => row.service ? { ...row, service: next.find((service) => service.itemId === row.service?.itemId) ?? row.service } : row))
            } onRemoveService={isView ? undefined : (itemId) => onChangeItems((prev) =>
              prev.filter((row) => row.service?.itemId !== itemId))
            } />
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground tabular-nums">
          <span>
            {facilities.Warehouse.name}: <strong className="text-foreground">{totalWh}</strong>
          </span>
          <span>
            {facilities.Store.name}: <strong className="text-foreground">{totalSt}</strong>
          </span>
          <span>
            Total Qty: <strong className="text-foreground">{totalQty}</strong>
          </span>
          <span>
            Items: <strong className="text-foreground">{items.length}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isView && hasAnyError && (
            <span className="flex items-center gap-1 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              Fix invalid allocations
            </span>
          )}
          {isView && onReviewBilling && (
            <Button
              type="button"
              size="sm"
              variant="saveSubmit"
              onClick={onReviewBilling}
              className="h-8 text-xs"
            >
              Review Billing
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCancelClick}
            className="h-8 text-xs"
          >
            {isView ? "Close" : "Cancel"}
          </Button>
          {!isView && (
            <Button
              type="button"
              size="sm"
              disabled={!canConfirm}
              title={
                !canConfirm
                  ? invalidAccessoryChoice
                    ? "Review the accessory choice for each service"
                    : totalQty <= 0
                      ? "Enter at least 1 unit to issue"
                      : !isDC && !returnDate
                        ? "Select a follow-up date"
                        : "Fix validation errors before confirming"
                  : undefined
              }
              onClick={handleConfirmClick}
              className="h-8 text-xs"
              data-testid={isDC ? "confirm-issue-dc" : "confirm-sample-slip"}
            >
              {isDC ? "Confirm & Issue DC" : "Confirm Sample Slip"}
            </Button>
          )}
        </div>
      </div>

    </div>
  );
}
