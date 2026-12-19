"use client";

import * as React from "react";
import { AlertTriangle, Camera, Paperclip, Search, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatCurrency } from "@/lib/format";
import { type StatusTone } from "@/lib/status-styles";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCrmStore } from "@/lib/crm-store";
import type { Item } from "@/lib/items-data";
import { cn } from "@/lib/utils";

export function formatDlpInr(dlp?: number): string {
  if (dlp === undefined || !Number.isFinite(dlp) || dlp <= 0) {
    return "—";
  }
  return formatCurrency(dlp);
}

type BulkReviewStatus =
  | "Increased"
  | "Decreased"
  | "Unchanged"
  | "Unmatched"
  | "New Price";

function bulkReviewStatusTone(status: BulkReviewStatus): StatusTone {
  switch (status) {
    case "Increased":
      return "success";
    case "Decreased":
      return "danger";
    case "New Price":
      return "info";
    case "Unmatched":
      return "warning";
    default:
      return "muted";
  }
}

interface ExtractedPriceRow {
  rowKey: string;
  itemCode: string;
  itemName: string;
  newDlp: number;
  matchedItem?: Item;
  status: BulkReviewStatus;
}

export interface PriceListDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: "manage" | "reference";
}

function computeStatus(currentDlp: number | undefined, newDlp: number): BulkReviewStatus {
  if (currentDlp === undefined || currentDlp <= 0) return "New Price";
  if (newDlp > currentDlp) return "Increased";
  if (newDlp < currentDlp) return "Decreased";
  return "Unchanged";
}

const SIMULATED_EXTRACTED_ROWS: {
  itemCode: string;
  itemName: string;
  dlp: number;
}[] = [
  {
    itemCode: "871869967123",
    itemName: "LED Panel Light 18W",
    dlp: 510,
  },
  {
    itemCode: "871869967456",
    itemName: "COB Spotlight 12W Warm White",
    dlp: 340,
  },
  {
    itemCode: "ARK-STR-24V",
    itemName: "LED Strip 24V",
    dlp: 220,
  },
  {
    itemCode: "SIG-BULK-9W",
    itemName: "Philips 9W LED Bulb (Bulk Pack)",
    dlp: 110,
  },
  {
    itemCode: "SUP-TRACK-20W",
    itemName: "20W Commercial Track Light",
    dlp: 890,
  },
];

export function PriceListDrawer({
  open,
  onOpenChange,
  mode = "manage",
}: PriceListDrawerProps) {
  const {
    stockItems: items,
    priceListLastUpdated,
    updateItemDlp,
    bulkUpdateItemDlps,
  } = useCrmStore();

  const isManage = mode === "manage";
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [editingItemId, setEditingItemId] = React.useState<string | null>(null);
  const [newDlpInput, setNewDlpInput] = React.useState("");

  // Bulk import review state
  const [reviewRows, setReviewRows] = React.useState<ExtractedPriceRow[] | null>(
    null
  );
  const [selectedReviewKeys, setSelectedReviewKeys] = React.useState<string[]>(
    []
  );
  const [importLabel, setImportLabel] = React.useState<string>("");

  const filteredItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) =>
      [it.itemCode, it.itemName, it.brand]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [items, searchQuery]);

  function handleSelectRowForEdit(item: Item) {
    if (!isManage) return;
    if (editingItemId === item.id) {
      setEditingItemId(null);
      setNewDlpInput("");
      return;
    }
    setEditingItemId(item.id);
    setNewDlpInput(item.dlp !== undefined ? String(item.dlp) : "");
  }

  function handleSaveInlineDlp(item: Item) {
    const parsed = Number(newDlpInput);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Please enter a valid DLP greater than zero.");
      return;
    }
    const res = updateItemDlp(item.id, parsed);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(`Updated DLP for ${item.itemName} to ${formatDlpInr(parsed)}.`);
    setEditingItemId(null);
    setNewDlpInput("");
  }

  function triggerSimulatedImport(source: string) {
    const mapped: ExtractedPriceRow[] = SIMULATED_EXTRACTED_ROWS.map(
      (raw, idx) => {
        const matchedItem = items.find(
          (it) =>
            it.itemCode.trim().toLowerCase() ===
            raw.itemCode.trim().toLowerCase()
        );
        const status: BulkReviewStatus = matchedItem
          ? computeStatus(matchedItem.dlp, raw.dlp)
          : "Unmatched";
        return {
          rowKey: `REV-${idx}-${raw.itemCode}`,
          itemCode: raw.itemCode,
          itemName: matchedItem?.itemName ?? raw.itemName,
          newDlp: raw.dlp,
          matchedItem,
          status,
        };
      }
    );

    setReviewRows(mapped);
    setSelectedReviewKeys(
      mapped
        .filter((r) => r.status !== "Unmatched" && r.status !== "Unchanged")
        .map((r) => r.rowKey)
    );
    setImportLabel(source);
    setEditingItemId(null);
  }

  function handleApplyBulkUpdate() {
    if (!reviewRows) return;
    const updates = reviewRows
      .filter(
        (r) =>
          selectedReviewKeys.includes(r.rowKey) &&
          r.matchedItem &&
          r.status !== "Unmatched"
      )
      .map((r) => ({
        itemId: r.matchedItem!.id,
        dlp: r.newDlp,
      }));

    if (updates.length === 0) {
      toast.error("Select at least one matched item to update.");
      return;
    }

    const res = bulkUpdateItemDlps(updates);
    toast.success(
      `Updated DLP for ${res.updatedCount} item(s) from ${importLabel}.`
    );
    setReviewRows(null);
    setSelectedReviewKeys([]);
    setImportLabel("");
  }

  const unmatchedReviewCount = React.useMemo(
    () => (reviewRows ? reviewRows.filter((r) => r.status === "Unmatched").length : 0),
    [reviewRows]
  );

  const matchedReviewRows = React.useMemo(
    () => (reviewRows ? reviewRows.filter((r) => r.status !== "Unmatched") : []),
    [reviewRows]
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="!inset-y-3 !right-3 flex !h-[calc(100dvh-1.5rem)] !w-[calc(100vw-1.5rem)] flex-col gap-0 rounded-2xl border border-border/60 !bg-background/55 p-0 shadow-2xl backdrop-blur-xl sm:!w-[25vw] sm:!min-w-[320px] sm:!max-w-[390px]"
      >
        {/* Fixed Header */}
        <SheetHeader className="shrink-0 border-b border-border/60 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SheetTitle className="text-base font-semibold">
                Price List
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                {isManage
                  ? "Manage supplier-recommended selling prices."
                  : "Supplier-recommended selling prices."}
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close Price List drawer"
              onClick={() => onOpenChange(false)}
              className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {!reviewRows && (
            <div className="space-y-3 pt-3">
              {isManage && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => triggerSimulatedImport("Captured Price List")}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture Price List
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Attach Price List
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        triggerSimulatedImport(file.name);
                        e.target.value = "";
                      }
                    }}
                  />
                </div>
              )}

              <div className="relative overflow-hidden rounded-lg border border-border/60 bg-background/35 backdrop-blur-md shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search items or item codes..."
                  className="h-8 border-0 bg-transparent pl-8 text-xs shadow-none focus-visible:ring-0 dark:bg-transparent"
                />
              </div>
            </div>
          )}
        </SheetHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {reviewRows ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold">
                    Review Extracted Price List
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Source: {importLabel}
                  </p>
                </div>
                <Badge variant="secondary" className="text-[11px] tabular-nums">
                  {selectedReviewKeys.length} selected
                </Badge>
              </div>

              {unmatchedReviewCount > 0 && (
                <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {unmatchedReviewCount}{" "}
                    {unmatchedReviewCount === 1 ? "item" : "items"} could not be
                    matched with the Item Master and will be excluded.
                  </span>
                </div>
              )}

              <div className="overflow-x-auto rounded-md border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead className="w-9">
                        <Checkbox
                          aria-label="Select all matched price updates"
                          checked={
                            matchedReviewRows.length > 0 &&
                            matchedReviewRows.every((r) =>
                              selectedReviewKeys.includes(r.rowKey)
                            )
                          }
                          onCheckedChange={(checked) =>
                            setSelectedReviewKeys(
                              checked === true
                                ? matchedReviewRows.map((r) => r.rowKey)
                                : []
                            )
                          }
                        />
                      </TableHead>
                      <TableHead>Item</TableHead>
                      <TableHead className="w-28 text-right">DLP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reviewRows.map((row) => {
                      const isUnmatched = row.status === "Unmatched";
                      return (
                        <TableRow
                          key={row.rowKey}
                          className={
                            isUnmatched
                              ? "border-border/60 bg-amber-500/10 dark:bg-amber-500/15"
                              : "border-border/60"
                          }
                        >
                          <TableCell className="align-top pt-2.5">
                            <Checkbox
                              disabled={isUnmatched}
                              aria-label={`Select ${row.itemName}`}
                              checked={
                                !isUnmatched &&
                                selectedReviewKeys.includes(row.rowKey)
                              }
                              onCheckedChange={(checked) =>
                                setSelectedReviewKeys((prev) =>
                                  checked === true
                                    ? [...prev, row.rowKey]
                                    : prev.filter((k) => k !== row.rowKey)
                                )
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="text-xs font-medium leading-snug">
                                {row.itemName}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {row.itemCode}
                                  {row.matchedItem
                                    ? ` · ${row.matchedItem.uom}`
                                    : ""}
                                </span>
                                <StatusBadge
                                  status={row.status}
                                  tone={bulkReviewStatusTone(row.status)}
                                  compact
                                  className="!px-1.5"
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right align-top tabular-nums">
                            <div className="text-xs font-semibold">
                              {formatDlpInr(row.newDlp)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatDlpInr(row.matchedItem?.dlp)}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setReviewRows(null);
                    setSelectedReviewKeys([]);
                    setImportLabel("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleApplyBulkUpdate}
                >
                  Update Price List
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Updated at: {priceListLastUpdated}</span>
                <span className="tabular-nums">
                  {filteredItems.length} item(s)
                </span>
              </div>

              <div className="overflow-x-auto rounded-md border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border/60 hover:bg-transparent">
                      <TableHead>Item</TableHead>
                      <TableHead className="w-24 text-right">DLP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={2}
                          className="py-6 text-center text-xs text-muted-foreground"
                        >
                          No items found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredItems.map((item) => {
                        const isEditing = isManage && editingItemId === item.id;
                        return (
                          <React.Fragment key={item.id}>
                            <TableRow
                              onClick={() => handleSelectRowForEdit(item)}
                              className={
                                isManage
                                  ? `cursor-pointer border-border/60 hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03] ${
                                      isEditing ? "bg-foreground/[0.04]" : ""
                                    }`
                                  : "border-border/60"
                              }
                            >
                              <TableCell>
                                <div className="text-xs font-medium leading-snug">
                                  {item.itemName}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                  {item.itemCode || "—"} · {item.uom}
                                </div>
                              </TableCell>
                              <TableCell className="text-right align-top text-xs font-semibold tabular-nums">
                                {formatDlpInr(item.dlp)}
                              </TableCell>
                            </TableRow>

                            {isEditing && (
                              <TableRow className="border-border/60 bg-muted/30 hover:bg-muted/30">
                                <TableCell colSpan={2} className="p-3">
                                  <div className="space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                      <div>
                                        <span className="font-semibold">
                                          {item.itemName}
                                        </span>
                                        <span className="ml-2 font-mono text-[11px] text-muted-foreground">
                                          {item.itemCode || "—"}
                                        </span>
                                      </div>
                                      <span className="text-[11px] text-muted-foreground tabular-nums">
                                        Current DLP: {formatDlpInr(item.dlp)}
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-end gap-2">
                                      <div className="w-40 space-y-1">
                                        <Label
                                          htmlFor={`dlp-${item.id}`}
                                          className="text-[11px]"
                                        >
                                          New DLP
                                        </Label>
                                        <Input
                                          id={`dlp-${item.id}`}
                                          type="number"
                                          min={1}
                                          step="0.01"
                                          value={newDlpInput}
                                          onChange={(e) =>
                                            setNewDlpInput(e.target.value)
                                          }
                                          placeholder="Enter DLP..."
                                          className="h-8 bg-background text-xs tabular-nums"
                                        />
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => {
                                            setEditingItemId(null);
                                            setNewDlpInput("");
                                          }}
                                          className="h-8 text-xs"
                                        >
                                          Cancel
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          onClick={() =>
                                            handleSaveInlineDlp(item)
                                          }
                                          className="h-8 text-xs"
                                        >
                                          Update
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                </TableCell>
                              </TableRow>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
