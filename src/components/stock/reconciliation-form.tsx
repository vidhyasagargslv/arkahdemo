"use client";

import * as React from "react";
import { AlertTriangle, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";
import { formatStockAdjustmentId } from "@/lib/format";
import { useCrmStore } from "@/lib/crm-store";
import type {
  StockLocation,
  StockReconciliationRecord,
} from "@/lib/procurement-engine";

interface DraftReconLine {
  localId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: "PCS" | "Meter";
  location: StockLocation;
  expectedSystemQty: number;
  actualQty: string;
  remarks: string;
}

export function formatAdjustment(adj: number): string {
  if (adj > 0) return `+${adj}`;
  if (adj < 0) return `−${Math.abs(adj)}`;
  return "0";
}

export function adjustmentClassName(adj: number): string {
  if (adj > 0) return "font-semibold text-[#027A48] dark:text-[#40c057]";
  if (adj < 0) return "font-semibold text-[#B91C1C] dark:text-[#e24c4c]";
  return "text-muted-foreground";
}

export function ReconciliationForm({
  existingReconciliation,
  onSaved,
}: {
  existingReconciliation?: StockReconciliationRecord;
  onSaved: (record: StockReconciliationRecord) => void;
}) {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const recordId = existingReconciliation?.id;
  React.useEffect(() => {
    if (recordId) titleRef.current?.focus();
  }, [recordId]);
  const {
    facilities,
    items,
    warehouseStockByItem,
    storeStockByItem,
    stockLedger,
    saveReconciliationDraftAction,
    submitReconciliationAction,
  } = useCrmStore();

  const today = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const isLocked = existingReconciliation?.status === "Submitted";

  const getSystemQty = React.useCallback(
    (itemId: string, location: StockLocation) => {
      if (!itemId) return 0;
      return location === "Warehouse"
        ? (warehouseStockByItem[itemId] ?? 0)
        : (storeStockByItem[itemId] ?? 0);
    },
    [warehouseStockByItem, storeStockByItem]
  );

  const [reconDate, setReconDate] = React.useState(
    existingReconciliation?.date ?? today
  );
  const [systemDriftWarning, setSystemDriftWarning] = React.useState<
    string | null
  >(null);

  const [lines, setLines] = React.useState<DraftReconLine[]>(() => {
    if (existingReconciliation && existingReconciliation.items.length > 0) {
      return existingReconciliation.items.map((it) => ({
        localId: it.lineId,
        itemId: it.itemId,
        itemCode: it.itemCode,
        itemName: it.itemName,
        uom: it.uom,
        location: it.location,
        expectedSystemQty: it.systemQty,
        actualQty: it.actualQty !== null ? String(it.actualQty) : "",
        remarks: it.remarks,
      }));
    }
    return [
      {
        localId: "REC-LINE-1",
        itemId: "",
        itemCode: "",
        itemName: "",
        uom: "PCS",
        location: "Warehouse",
        expectedSystemQty: 0,
        actualQty: "",
        remarks: "",
      },
    ];
  });

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  function isDuplicatePair(
    itemId: string,
    location: StockLocation,
    excludeLocalId: string
  ) {
    if (!itemId) return false;
    return lines.some(
      (l) =>
        l.localId !== excludeLocalId &&
        l.itemId === itemId &&
        l.location === location
    );
  }

  function handleAddLine() {
    setLines((prev) => [
      ...prev,
      {
        localId: `REC-LINE-${crypto.randomUUID()}`,
        itemId: "",
        itemCode: "",
        itemName: "",
        uom: "PCS",
        location: "Warehouse",
        expectedSystemQty: 0,
        actualQty: "",
        remarks: "",
      },
    ]);
    markDirty();
  }

  function buildPayload() {
    return {
      id: existingReconciliation?.id,
      date: reconDate,
      createdBy: existingReconciliation?.createdBy ?? "Store Manager",
      items: lines.map((l) => ({
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        uom: l.uom,
        location: l.location,
        expectedSystemQty: l.expectedSystemQty,
        actualQty:
          l.actualQty.trim() === "" ? null : Number(l.actualQty),
        remarks: l.remarks,
      })),
    };
  }

  function handleSaveDraft() {
    const res = saveReconciliationDraftAction(buildPayload());
    if (res.error || !res.reconciliation) {
      toast.error(res.error ?? "Unable to save Draft reconciliation.");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    setSystemDriftWarning(null);
    toast.success(`Saved Draft ${formatStockAdjustmentId(res.reconciliation.id)}.`);
    onSaved(res.reconciliation);
  }

  function handleSubmit() {
    const res = submitReconciliationAction(buildPayload());
    if (res.systemQtyChanged) {
      // Refresh expectedSystemQty to current system stock so user can review
      setLines((prev) =>
        prev.map((l) => ({
          ...l,
          expectedSystemQty: l.itemId
            ? getSystemQty(l.itemId, l.location)
            : l.expectedSystemQty,
        }))
      );
      setSystemDriftWarning(
        res.error ??
          "System stock has changed since this reconciliation was prepared. Please review Actual Qty before submitting."
      );
      toast.error("System stock changed. Please review Actual Qty.");
      return;
    }

    if (res.error || !res.reconciliation) {
      toast.error(res.error ?? "Unable to submit Stock Reconciliation.");
      return;
    }

    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    setSystemDriftWarning(null);
    toast.success(
      `Submitted ${formatStockAdjustmentId(res.reconciliation.id)} and updated inventory & Stock Ledger.`
    );
    onSaved(res.reconciliation);
  }

  const saveFromHeader = React.useEffectEvent(() => handleSaveDraft());
  React.useEffect(() => {
    if (isLocked) return;
    const save = () => saveFromHeader();
    const confirm = () => setConfirmOpen(true);
    window.addEventListener("save-stock-adjustment", save);
    window.addEventListener("confirm-stock-adjustment", confirm);
    return () => {
      window.removeEventListener("save-stock-adjustment", save);
      window.removeEventListener("confirm-stock-adjustment", confirm);
    };
  }, [isLocked]);

  const relatedLedgerEntries = React.useMemo(() => {
    if (!existingReconciliation) return [];
    return stockLedger.filter(
      (e) => e.referenceId === existingReconciliation.id
    );
  }, [existingReconciliation, stockLedger]);

  return (
    <>
      <section className="space-y-4" aria-labelledby="stock-adjustment-title">
        <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="stock-adjustment-title" ref={titleRef} tabIndex={-1} className="font-semibold">
              {existingReconciliation ? formatStockAdjustmentId(existingReconciliation.id) : "New Adjustment"}
            </h2>
            {existingReconciliation && <StatusBadge status={existingReconciliation.status} />}
          </div>
          <div className="max-w-xs space-y-1.5">
            <Label htmlFor="recon-date" className="text-xs">
              Adjustment Date <span className="text-destructive">*</span>
            </Label>
            <Input
              id="recon-date"
              type="date"
              disabled={isLocked}
              value={reconDate}
              onChange={(e) => {
                setReconDate(e.target.value);
                markDirty();
              }}
              className="h-9 text-xs tabular-nums"
            />
          </div>

          {systemDriftWarning && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{systemDriftWarning}</span>
            </div>
          )}

          {/* Adjustment Items Table */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Adjustment Items
            </h4>

            <div className="overflow-x-auto rounded-md border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="min-w-[220px]">
                      Item Code / Name
                    </TableHead>
                    <TableHead className="w-32">Location</TableHead>
                    <TableHead className="w-24 text-right">
                      {isLocked ? "Previous Qty" : "System Qty"}
                    </TableHead>
                    <TableHead className="w-28 text-right">
                      Actual Qty
                    </TableHead>
                    <TableHead className="w-24 text-right">
                      Adjustment
                    </TableHead>
                    <TableHead className="min-w-[200px]">Remarks</TableHead>
                    {!isLocked && (
                      <TableHead className="w-20 text-center">Action</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line, index) => {
                    const sysQty = isLocked
                      ? line.expectedSystemQty
                      : line.itemId
                        ? getSystemQty(line.itemId, line.location)
                        : 0;
                    const hasActual = line.actualQty.trim() !== "";
                    const actualNum = hasActual ? Number(line.actualQty) : null;
                    const adj =
                      actualNum !== null && Number.isFinite(actualNum)
                        ? actualNum - sysQty
                        : null;

                    return (
                      <TableRow
                        key={line.localId}
                        className="border-border/60"
                      >
                        <TableCell className="align-top pt-2.5">
                          {isLocked ? (
                            <div>
                              <div className="text-xs font-medium">
                                {line.itemName}
                              </div>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                {line.itemCode || "—"} · {line.uom}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <ItemCombobox
                                stockedOnly
                                value={line.itemId}
                                onValueChange={(itemId) => {
                                  const matched = items.find(
                                    (i) => i.id === itemId
                                  );
                                  if (!matched) return;
                                  if (
                                    isDuplicatePair(
                                      itemId,
                                      line.location,
                                      line.localId
                                    )
                                  ) {
                                    toast.error(
                                      `${matched.itemName} (${facilities[line.location].name}) is already in this reconciliation.`
                                    );
                                    return;
                                  }
                                  const nextSys = getSystemQty(
                                    itemId,
                                    line.location
                                  );
                                  setLines((prev) =>
                                    prev.map((it) =>
                                      it.localId === line.localId
                                        ? {
                                            ...it,
                                            itemId,
                                            itemCode: matched.itemCode || "—",
                                            itemName: matched.itemName,
                                            uom: matched.uom,
                                            expectedSystemQty: nextSys,
                                          }
                                        : it
                                    )
                                  );
                                  markDirty();
                                }}
                                className="h-8 text-xs [&_input]:text-xs"
                              />
                              {line.itemCode && (
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {line.itemCode} · {line.uom}
                                </div>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="align-top pt-2.5">
                          {isLocked ? (
                            <span className="flex h-8 items-center text-xs">
                              {facilities[line.location].name}
                            </span>
                          ) : (
                            <Select
                              value={line.location}
                              onValueChange={(val) => {
                                if (!val) return;
                                const nextLoc = val as StockLocation;
                                if (
                                  line.itemId &&
                                  isDuplicatePair(
                                    line.itemId,
                                    nextLoc,
                                    line.localId
                                  )
                                ) {
                                  toast.error(
                                    `${line.itemName} (${nextLoc}) is already in this reconciliation.`
                                  );
                                  return;
                                }
                                const nextSys = getSystemQty(
                                  line.itemId,
                                  nextLoc
                                );
                                setLines((prev) =>
                                  prev.map((it) =>
                                    it.localId === line.localId
                                      ? {
                                          ...it,
                                          location: nextLoc,
                                          expectedSystemQty: nextSys,
                                        }
                                      : it
                                  )
                                );
                                markDirty();
                              }}
                            >
                              <SelectTrigger className="h-8 w-full text-xs">
                                <SelectValue>{facilities[line.location].name}</SelectValue>
                              </SelectTrigger>
                              <SelectContent className="bg-white shadow-xl dark:bg-zinc-950">
                                <SelectItem value="Warehouse">
                                  {facilities.Warehouse.name}
                                </SelectItem>
                                <SelectItem value="Store">{facilities.Store.name}</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        </TableCell>
                        <TableCell className="align-top pt-2.5 text-right text-xs text-muted-foreground tabular-nums">
                          <span className="flex h-8 items-center justify-end">
                            {line.itemId ? sysQty : "—"}
                          </span>
                        </TableCell>
                        <TableCell className="align-top pt-2.5 text-right">
                          {isLocked ? (
                            <span className="flex h-8 items-center justify-end text-xs font-medium tabular-nums">
                              {line.actualQty || "—"}
                            </span>
                          ) : (
                            <Input
                              type="number"
                              min={0}
                              step={line.uom === "Meter" ? "any" : "1"}
                              disabled={!line.itemId}
                              value={line.actualQty}
                              placeholder="Enter qty"
                              onChange={(e) => {
                                setLines((prev) =>
                                  prev.map((it) =>
                                    it.localId === line.localId
                                      ? { ...it, actualQty: e.target.value }
                                      : it
                                  )
                                );
                                markDirty();
                              }}
                              className="ml-auto h-8 w-24 text-right text-xs tabular-nums"
                            />
                          )}
                        </TableCell>
                        <TableCell className="align-top pt-2.5 text-right text-xs tabular-nums">
                          <span className="flex h-8 items-center justify-end">
                            {adj === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span className={adjustmentClassName(adj)}>
                                {formatAdjustment(adj)}
                              </span>
                            )}
                          </span>
                        </TableCell>
                        <TableCell className="align-top pt-2.5">
                          {isLocked ? (
                            <span className="flex h-8 items-center text-xs text-muted-foreground">
                              {line.remarks || "—"}
                            </span>
                          ) : (
                            <Input
                              value={line.remarks}
                              placeholder={
                                adj !== null && adj !== 0
                                  ? "Reason required *"
                                  : "Optional remarks..."
                              }
                              onChange={(e) => {
                                setLines((prev) =>
                                  prev.map((it) =>
                                    it.localId === line.localId
                                      ? { ...it, remarks: e.target.value }
                                      : it
                                  )
                                );
                                markDirty();
                              }}
                              className="h-8 text-xs"
                            />
                          )}
                        </TableCell>
                        {!isLocked && (
                          <TableCell className="align-top pt-2.5 text-center">
                            <div className="flex items-center justify-end gap-1">
                              {index === lines.length - 1 && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="icon"
                                  aria-label="Add item"
                                  onClick={handleAddLine}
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
                                disabled={lines.length === 1}
                                onClick={() => {
                                  setLines((prev) =>
                                    prev.filter(
                                      (it) => it.localId !== line.localId
                                    )
                                  );
                                  markDirty();
                                }}
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        {/* Stock Ledger Entries for Submitted Reconciliation */}
        {isLocked && relatedLedgerEntries.length > 0 && (
          <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">Stock Ledger Entries</h3>
              <Badge variant="secondary" className="text-xs tabular-nums">
                {relatedLedgerEntries.length}
              </Badge>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="w-24">Ledger ID</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead className="w-24">Location</TableHead>
                    <TableHead className="w-32">Movement</TableHead>
                    <TableHead className="w-20 text-right">Qty</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {relatedLedgerEntries.map((entry) => (
                    <TableRow key={entry.id} className="border-border/60">
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {entry.id}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {entry.itemName}
                      </TableCell>
                      <TableCell className="text-xs">{facilities[entry.location].name}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={entry.movementType}
                          tone={
                            entry.movementType === "Stock Inward"
                              ? "success"
                              : "danger"
                          }
                          compact
                        />
                      </TableCell>
                      <TableCell className="text-right text-xs font-semibold tabular-nums">
                        {entry.qty}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {entry.remarks}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </section>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit Stock Adjustment</DialogTitle>
            <DialogDescription>
              This sets stock at each selected location to the entered actual quantity and records the change in the Stock Ledger.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button variant="saveSubmit" type="button" onClick={() => {
              setConfirmOpen(false);
              handleSubmit();
            }}>Submit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
