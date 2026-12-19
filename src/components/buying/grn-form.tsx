"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Camera,
  Paperclip,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ItemCombobox } from "@/components/stock/item-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore } from "@/lib/crm-store";
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";
import {
  hasDuplicateSupplierInvoice,
  type GrnRecord,
} from "@/lib/procurement-engine";

interface DraftGrnLine {
  localId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  invoiceQty?: number;
  extractedItemCode?: string;
  extractedItemName?: string;
  excluded?: boolean;
  warehouseQty: string;
  storeQty: string;
}

export function GrnForm({ existingGrn }: { existingGrn?: GrnRecord }) {
  const router = useRouter();
  const {
    facilities,
    items,
    grns,
    suppliers,
    saveGrnDraftAction,
    submitGrnAction,
    cancelGrnAction,
  } = useCrmStore();

  const stockedItems = items.filter((item) => !item.id.startsWith("MOCK-") && item.maintainStock !== false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const today = React.useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [supplier, setSupplier] = React.useState(existingGrn?.supplier ?? "");
  const [grnDate, setGrnDate] = React.useState(existingGrn?.date ?? today);
  const [invoiceNo, setInvoiceNo] = React.useState(
    existingGrn?.invoiceNo ?? ""
  );
  const [invoiceDate, setInvoiceDate] = React.useState(
    existingGrn?.invoiceDate ?? today
  );
  const [remarks, setRemarks] = React.useState(existingGrn?.remarks ?? "");
  const [entryMethod, setEntryMethod] = React.useState<
    "Manual" | "Capture" | "Attach"
  >(existingGrn?.entryMethod ?? "Manual");
  const [attachmentName, setAttachmentName] = React.useState<string | undefined>(
    existingGrn?.attachmentName
  );

  const [lines, setLines] = React.useState<DraftGrnLine[]>(() => {
    if (existingGrn && existingGrn.items.length > 0) {
      return existingGrn.items.map((it) => ({
        localId: it.lineId,
        itemId: it.itemId,
        itemCode: it.itemCode,
        itemName: it.itemName,
        invoiceQty: it.invoiceQty,
        extractedItemCode: it.extractedItemCode,
        extractedItemName: it.extractedItemName,
        excluded: it.excluded,
        warehouseQty: String(it.warehouseQty),
        storeQty: String(it.storeQty),
      }));
    }
    return [
      {
        localId: "LINE-1",
        itemId: "",
        itemCode: "",
        itemName: "",
        warehouseQty: "0",
        storeQty: "0",
      },
    ];
  });

  const isLocked = existingGrn ? existingGrn.status !== "Draft" : false;

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  React.useEffect(() => {
    if (isLocked) return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("supplierDraft");
    const createdSupplier = params.get("supplierName");
    if (!token || !createdSupplier) return;
    const key = `grn-supplier-return:${token}`;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return;
    try {
      const draft = JSON.parse(raw);
      setGrnDate(draft.grnDate);
      setInvoiceNo(draft.invoiceNo);
      setInvoiceDate(draft.invoiceDate);
      setRemarks(draft.remarks);
      setEntryMethod(draft.entryMethod);
      setAttachmentName(draft.attachmentName);
      setLines(draft.lines);
      setSupplier(createdSupplier);
      markDirty();
    } catch {
      toast.error("The GRN draft could not be restored.");
    } finally {
      window.sessionStorage.removeItem(key);
    }
  }, [isLocked, markDirty]);

  function openNewSupplier() {
    const token = crypto.randomUUID();
    window.sessionStorage.setItem(
      `grn-supplier-return:${token}`,
      JSON.stringify({ grnDate, invoiceNo, invoiceDate, remarks, entryMethod, attachmentName, lines })
    );
    const returnUrl = new URL(window.location.href);
    returnUrl.searchParams.delete("supplierId");
    returnUrl.searchParams.delete("supplierName");
    returnUrl.searchParams.set("supplierDraft", token);
    const returnTo = returnUrl.pathname + returnUrl.search;
    router.push(`/dashboard/buying/supplier/new?returnTo=${encodeURIComponent(returnTo)}`);
  }

  const isDuplicateInvoice = React.useMemo(
    () =>
      hasDuplicateSupplierInvoice(
        grns,
        supplier,
        invoiceNo,
        existingGrn?.id
      ),
    [grns, supplier, invoiceNo, existingGrn?.id]
  );

  function populateSimulatedInvoice(
    method: "Capture" | "Attach",
    fileName?: string
  ) {
    const item1 = stockedItems[0];
    const item2 = stockedItems[1];
    const stamp = Date.now();
    setSupplier("Signify Innovations (Philips)");
    setInvoiceNo(
      method === "Capture"
        ? "INV-2418"
        : `INV-${Math.floor(2420 + Math.random() * 50)}`
    );
    setInvoiceDate(today);
    setEntryMethod(method);
    setAttachmentName(fileName);

    const simulated: DraftGrnLine[] = [];
    if (item1) {
      simulated.push({
        localId: `SIM-${stamp}-1`,
        itemId: item1.id,
        itemCode: item1.itemCode || "—",
        itemName: item1.itemName,
        invoiceQty: 25,
        extractedItemCode: item1.itemCode || "871869967123",
        extractedItemName: item1.itemName,
        warehouseQty: "20",
        storeQty: "5",
      });
    }
    if (item2) {
      simulated.push({
        localId: `SIM-${stamp}-2`,
        itemId: item2.id,
        itemCode: item2.itemCode || "—",
        itemName: item2.itemName,
        invoiceQty: 15,
        extractedItemCode: item2.itemCode || "871869967456",
        extractedItemName: item2.itemName,
        warehouseQty: "10",
        storeQty: "5",
      });
    }
    // Simulated unmatched supplier invoice items not found in Item Master
    simulated.push(
      {
        localId: `SIM-${stamp}-3`,
        itemId: "",
        itemCode: "SIG-DRV-40W",
        itemName: "Philips 40W Constant Current Driver",
        invoiceQty: 12,
        extractedItemCode: "SIG-DRV-40W",
        extractedItemName: "Philips 40W Constant Current Driver",
        warehouseQty: "0",
        storeQty: "0",
      },
      {
        localId: `SIM-${stamp}-4`,
        itemId: "",
        itemCode: "SUP-CON-IP67",
        itemName: "Waterproof IP67 3-Pin Connector Set",
        invoiceQty: 30,
        extractedItemCode: "SUP-CON-IP67",
        extractedItemName: "Waterproof IP67 3-Pin Connector Set",
        warehouseQty: "0",
        storeQty: "0",
      }
    );

    setLines(simulated);
    markDirty();
    toast.success(
      method === "Capture"
        ? "Simulated invoice capture populated matched and unmatched items."
        : `Attached ${fileName ?? "invoice"} and populated matched and unmatched items.`
    );
  }

  function handleAddLine() {
    setLines((prev) => [
      ...prev,
      {
        localId: `LINE-${crypto.randomUUID()}`,
        itemId: "",
        itemCode: "",
        itemName: "",
        warehouseQty: "0",
        storeQty: "0",
      },
    ]);
    markDirty();
  }

  function buildGrnPayload() {
    return {
      id: existingGrn?.id,
      date: grnDate,
      supplier,
      invoiceNo,
      invoiceDate,
      remarks,
      entryMethod,
      attachmentName,
      createdBy: existingGrn?.createdBy ?? "Store Manager",
      items: lines.map((l) => {
        const isMatched = l.itemId.trim() !== "";
        return {
          itemId: l.itemId,
          itemCode: l.itemCode,
          itemName: l.itemName,
          invoiceQty: l.invoiceQty,
          extractedItemCode: l.extractedItemCode,
          extractedItemName: l.extractedItemName,
          warehouseQty: isMatched
            ? Math.max(0, Math.floor(Number(l.warehouseQty) || 0))
            : 0,
          storeQty: isMatched
            ? Math.max(0, Math.floor(Number(l.storeQty) || 0))
            : 0,
        };
      }),
    };
  }

  function handleSaveDraft() {
    const res = saveGrnDraftAction(buildGrnPayload());
    if (res.error || !res.grn) {
      toast.error(res.error ?? "Unable to save Draft GRN.");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    toast.success(`Saved Draft ${res.grn.id}.`);
    if (!existingGrn) {
      router.push(`/dashboard/buying/grn/${res.grn.id}`);
    }
  }

  function handleSubmit() {
    const res = submitGrnAction(buildGrnPayload());
    if (res.error || !res.grn) {
      toast.error(res.error ?? "Unable to submit GRN.");
      return;
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    toast.success(
      `Submitted ${res.grn.id} and updated ${facilities.Warehouse.name} & ${facilities.Store.name} stock.`
    );
    if (!existingGrn) {
      router.push(`/dashboard/buying/grn/${res.grn.id}`);
    }
  }

  function handleCancel() {
    if (!existingGrn) return;
    const res = cancelGrnAction(existingGrn.id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    toast.success(`Cancelled Draft ${existingGrn.id}.`);
  }

  const handleSaveRef = React.useRef(handleSaveDraft);
  handleSaveRef.current = handleSaveDraft;
  const handleSubmitRef = React.useRef(handleSubmit);
  handleSubmitRef.current = handleSubmit;
  const handleCancelRef = React.useRef(handleCancel);
  handleCancelRef.current = handleCancel;

  React.useEffect(() => {
    const onSave = () => handleSaveRef.current();
    const onSubmit = () => handleSubmitRef.current();
    const onCancel = () => handleCancelRef.current();
    window.addEventListener("save-grn", onSave);
    window.addEventListener("submit-grn", onSubmit);
    window.addEventListener("cancel-grn", onCancel);
    return () => {
      window.removeEventListener("save-grn", onSave);
      window.removeEventListener("submit-grn", onSubmit);
      window.removeEventListener("cancel-grn", onCancel);
    };
  }, []);

  const totals = React.useMemo(() => {
    return lines.reduce(
      (acc, l) => {
        const isMatched = l.itemId.trim() !== "";
        const isExtractedUnmatched =
          !isMatched && Boolean(l.extractedItemName || l.itemName);
        const wh = isMatched
          ? Math.max(0, Math.floor(Number(l.warehouseQty) || 0))
          : 0;
        const st = isMatched
          ? Math.max(0, Math.floor(Number(l.storeQty) || 0))
          : 0;
        const inward = wh + st;
        const inv =
          l.invoiceQty !== undefined
            ? l.invoiceQty
            : isMatched
              ? inward
              : 0;

        return {
          invoice: acc.invoice + inv,
          warehouse: acc.warehouse + wh,
          store: acc.store + st,
          inward: acc.inward + inward,
          excluded: acc.excluded + (isExtractedUnmatched ? inv : 0),
          matchedCount: acc.matchedCount + (isMatched && inward > 0 ? 1 : 0),
          unmatchedCount:
            acc.unmatchedCount + (isExtractedUnmatched ? 1 : 0),
        };
      },
      {
        invoice: 0,
        warehouse: 0,
        store: 0,
        inward: 0,
        excluded: 0,
        matchedCount: 0,
        unmatchedCount: 0,
      }
    );
  }, [lines]);

  React.useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("grn-submit-summary", {
        detail: {
          matchedItems: totals.matchedCount,
          inwardQty: totals.inward,
          excludedItems: totals.unmatchedCount,
          excludedQty: totals.excluded,
        },
      })
    );
  }, [
    totals.matchedCount,
    totals.inward,
    totals.unmatchedCount,
    totals.excluded,
  ]);

  return (
    <>
      <div className="w-full space-y-5 lg:pr-56">
        <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-5 backdrop-blur-md">
          {!isLocked && (
            <div className="space-y-2 border-b border-border/50 pb-4">
              <div>
                <h3 className="text-sm font-semibold">
                  {existingGrn ? `Edit ${existingGrn.id}` : "Create GRN"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Record goods received from supplier.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => populateSimulatedInvoice("Capture")}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Capture Invoice
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                  Attach Invoice
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      populateSimulatedInvoice("Attach", file.name);
                      e.target.value = "";
                    }
                  }}
                />
                {attachmentName && (
                  <Badge variant="secondary" className="text-[11px]">
                    {attachmentName}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Or enter details manually below
              </p>
            </div>
          )}

          {/* Header Fields */}
          <fieldset
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label className="text-xs">
                Supplier <span className="text-destructive">*</span>
              </Label>
              {isLocked ? (
                <Input value={supplier} readOnly className="h-9 text-xs" />
              ) : (
                <SearchableSelect
                  value={supplier}
                  options={suppliers.map(({ name }) => ({ value: name, label: name }))}
                  onValueChange={(value) => {
                    setSupplier(value);
                    markDirty();
                  }}
                  placeholder="Select supplier..."
                  searchPlaceholder="Search suppliers..."
                  emptyText="No supplier"
                  footerAction={{
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <Plus className="size-3.5" aria-hidden="true" />
                        Supplier
                      </span>
                    ),
                    onSelect: openNewSupplier,
                  }}
                />
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">
                GRN Date <span className="text-destructive">*</span>
              </Label>
              <Input
                type="date"
                readOnly={isLocked}
                value={grnDate}
                onChange={(e) => {
                  setGrnDate(e.target.value);
                  markDirty();
                }}
                className="h-9 text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">
                Supplier Invoice No. <span className="text-destructive">*</span>
              </Label>
              <Input
                readOnly={isLocked}
                value={invoiceNo}
                onChange={(e) => {
                  setInvoiceNo(e.target.value);
                  markDirty();
                }}
                placeholder="e.g. INV-2401"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Invoice Date</Label>
              <Input
                type="date"
                readOnly={isLocked}
                value={invoiceDate}
                onChange={(e) => {
                  setInvoiceDate(e.target.value);
                  markDirty();
                }}
                className="h-9 text-xs tabular-nums"
              />
            </div>
          </fieldset>

          {isDuplicateInvoice && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Duplicate invoice number for this supplier. Multiple receipts
                against one invoice are allowed — enter only the actual newly
                received quantities.
              </span>
            </div>
          )}

          {/* Received Items */}
          <div className="space-y-2.5 pt-1">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Received Items
            </h4>

            {totals.unmatchedCount > 0 && (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {totals.unmatchedCount}{" "}
                  {totals.unmatchedCount === 1 ? "item" : "items"} could not be
                  matched with the Item Master and will be excluded from stock
                  inward.
                </span>
              </div>
            )}

            <div className="overflow-x-auto rounded-md border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="min-w-[260px]">
                      Item Name
                    </TableHead>
                    <TableHead className="w-28 text-center">{facilities.Warehouse.name}</TableHead>
                    <TableHead className="w-28 text-center">{facilities.Store.name}</TableHead>
                    <TableHead className="w-24 text-center">
                      Inward Qty
                    </TableHead>
                    {!isLocked && (
                      <TableHead className="w-14 text-center">Action</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line, index) => {
                    const isMatched = line.itemId.trim() !== "";
                    const isExtractedUnmatched =
                      !isMatched &&
                      Boolean(line.extractedItemName || line.itemName);
                    const wh = isMatched
                      ? Math.max(0, Math.floor(Number(line.warehouseQty) || 0))
                      : 0;
                    const st = isMatched
                      ? Math.max(0, Math.floor(Number(line.storeQty) || 0))
                      : 0;
                    const inwardQty = isMatched ? wh + st : 0;
                    return (
                      <TableRow
                        key={line.localId}
                        className={
                          isExtractedUnmatched
                            ? "border-border/60 bg-amber-500/10 hover:bg-amber-500/15 dark:bg-amber-500/15 dark:hover:bg-amber-500/20"
                            : "border-border/60"
                        }
                      >
                        <TableCell>
                          {isLocked ? (
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-medium">
                                  {line.itemName || line.extractedItemName}
                                </span>
                                {(line.excluded || isExtractedUnmatched) && (
                                  <Badge
                                    variant="secondary"
                                    className="rounded-full border border-dashed border-amber-500/70 bg-amber-500/15 px-2 py-0 text-[10px] font-medium text-amber-800 dark:text-amber-300"
                                  >
                                    Excluded
                                  </Badge>
                                )}
                              </div>
                              {isMatched && line.extractedItemName && line.extractedItemName !== line.itemName && (
                                <div className="text-[11px] text-muted-foreground">
                                  Supplier ref: {line.extractedItemCode} ·{" "}
                                  {line.extractedItemName}
                                </div>
                              )}
                            </div>
                          ) : isExtractedUnmatched ? (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-medium text-foreground">
                                  {line.extractedItemName || line.itemName}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="rounded-full border border-dashed border-amber-500/70 bg-amber-500/15 px-2 py-0 text-[10px] font-medium text-amber-800 dark:text-amber-300"
                                >
                                  Unmatched
                                </Badge>
                              </div>
                              <div className="font-mono text-[11px] text-muted-foreground">
                                Supplier Code: {line.extractedItemCode || "—"}
                              </div>
                              <ItemCombobox
                                stockedOnly
                                value={line.itemId}
                                onValueChange={(itemId) => {
                                  const matched = stockedItems.find(
                                    (i) => i.id === itemId
                                  );
                                  if (!matched) return;
                                  setLines((prev) =>
                                    prev.map((it) =>
                                      it.localId === line.localId
                                        ? {
                                            ...it,
                                            itemId,
                                            itemCode: matched.itemCode || "—",
                                            itemName: matched.itemName,
                                            warehouseQty: String(
                                              it.invoiceQty ?? 0
                                            ),
                                            storeQty: "0",
                                          }
                                        : it
                                    )
                                  );
                                  markDirty();
                                }}
                                className="h-8 text-xs [&_input]:text-xs"
                              />
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <ItemCombobox
                                stockedOnly
                                value={line.itemId}
                                onValueChange={(itemId) => {
                                  const matched = stockedItems.find(
                                    (i) => i.id === itemId
                                  );
                                  setLines((prev) =>
                                    prev.map((it) =>
                                      it.localId === line.localId
                                        ? {
                                            ...it,
                                            itemId,
                                            itemCode: matched?.itemCode || "—",
                                            itemName: matched?.itemName ?? "",
                                          }
                                        : it
                                    )
                                  );
                                  markDirty();
                                }}
                                className="h-8 text-xs [&_input]:text-xs"
                              />
                              {line.extractedItemName &&
                                line.extractedItemName !== line.itemName && (
                                  <div className="text-[11px] text-muted-foreground">
                                    Supplier ref: {line.extractedItemCode} ·{" "}
                                    {line.extractedItemName}
                                  </div>
                                )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell
                          className="align-top text-center"
                          title={
                            isExtractedUnmatched
                              ? "Item not found in Item Master. This item will not be inwarded."
                              : undefined
                          }
                        >
                          {isLocked ? (
                            <span className="text-xs tabular-nums">{wh}</span>
                          ) : (
                            <Input
                              type="number"
                              min={0}
                              disabled={!isMatched}
                              title={
                                !isMatched
                                  ? "Item not found in Item Master. This item will not be inwarded."
                                  : undefined
                              }
                              value={isMatched ? line.warehouseQty : "0"}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const cleaned =
                                  raw === ""
                                    ? ""
                                    : String(
                                        Math.max(
                                          0,
                                          Math.floor(Number(raw) || 0)
                                        )
                                      );
                                setLines((prev) =>
                                  prev.map((it) =>
                                    it.localId === line.localId
                                      ? { ...it, warehouseQty: cleaned }
                                      : it
                                  )
                                );
                                markDirty();
                              }}
                              className="mx-auto h-8 w-24 appearance-textfield [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-center text-xs tabular-nums disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          )}
                        </TableCell>
                        <TableCell
                          className="align-top text-center"
                          title={
                            isExtractedUnmatched
                              ? "Item not found in Item Master. This item will not be inwarded."
                              : undefined
                          }
                        >
                          {isLocked ? (
                            <span className="text-xs tabular-nums">{st}</span>
                          ) : (
                            <Input
                              type="number"
                              min={0}
                              disabled={!isMatched}
                              title={
                                !isMatched
                                  ? "Item not found in Item Master. This item will not be inwarded."
                                  : undefined
                              }
                              value={isMatched ? line.storeQty : "0"}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const cleaned =
                                  raw === ""
                                    ? ""
                                    : String(
                                        Math.max(
                                          0,
                                          Math.floor(Number(raw) || 0)
                                        )
                                      );
                                setLines((prev) =>
                                  prev.map((it) =>
                                    it.localId === line.localId
                                      ? { ...it, storeQty: cleaned }
                                      : it
                                  )
                                );
                                markDirty();
                              }}
                              className="mx-auto h-8 w-24 appearance-textfield [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-center text-xs tabular-nums disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          )}
                        </TableCell>
                        <TableCell className="align-top text-center text-xs font-semibold tabular-nums">
                          <div className="flex h-8 items-center justify-center">{inwardQty}</div>
                        </TableCell>
                        {!isLocked && (
                          <TableCell className="align-top">
                            <div className="flex h-8 items-center justify-center gap-1">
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
                                aria-label="Remove line item"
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
                <TableFooter className="bg-muted/20">
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableCell className="text-xs font-semibold">
                      Total Qty
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {totals.warehouse}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {totals.store}
                    </TableCell>
                    <TableCell className="text-center text-xs font-semibold tabular-nums">
                      {totals.inward}
                    </TableCell>
                    {!isLocked && <TableCell />}
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </div>

          {/* Remarks & Summary */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="grn-remarks" className="text-xs">
                Remarks
              </Label>
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground tabular-nums">
                <span>Invoice Qty: {totals.invoice}</span>
                <span>·</span>
                <span className="font-medium text-foreground">
                  Inward Qty: {totals.inward}
                </span>
                <span>·</span>
                <span
                  className={
                    totals.excluded > 0
                      ? "font-medium text-amber-700 dark:text-amber-400"
                      : undefined
                  }
                >
                  Excluded Qty: {totals.excluded}
                </span>
              </div>
            </div>
            <Textarea
              id="grn-remarks"
              rows={3}
              readOnly={isLocked}
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                markDirty();
              }}
              placeholder="Delivery vehicle, damage notes or receiving remarks..."
              className="min-h-[84px] border-border/60 bg-background/50 text-xs focus-visible:border-ring/60 focus-visible:ring-1"
            />
          </div>
        </div>
      </div>

      <aside className="fixed right-6 top-20 z-20 hidden w-48 border-l border-border/60 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav className="flex flex-col gap-0.5">
          <Link
            href="/dashboard/buying/purchase-list"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Purchase List</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/stock/inventory"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Inventory</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/purchase-order"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Purchase Order</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/supplier"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Supplier</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
        </nav>
      </aside>
    </>
  );
}
