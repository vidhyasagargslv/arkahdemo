"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

import { ActivityTimeline, useOpenFollowUp } from "@/components/sales/activity-timeline";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import {
  SalesCartEditor,
  salesCartOrderLines,
  type SalesCartRow,
  type SalesSlip,
} from "@/components/selling/sales-cart-editor";
import { SalesOrderEditContext } from "@/components/selling/sales-order-edit-context";
import { BillingReviewDialog } from "@/components/selling/billing-review-dialog";
import { RegularSlipEditor } from "@/components/selling/regular-slip";
import { SlipCreationDialog } from "@/components/selling/slip-creation-dialog";
import { hasUnbilledServices, prepareRegularSlipDraftLines, type RegularSlip, type FinalOrderLineItem, type SlipBillingSelection, type SlipServiceItem } from "@/lib/sales-lifecycle-engine";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore, type SalesOrderRecord } from "@/lib/crm-store";

const REGULAR_SLIP_DRAFT_PREFIX = "arkah:regular-slip:";

function SalesOrderDetailContent({
  salesOrder,
}: {
  salesOrder: SalesOrderRecord;
}) {
  const {
    customers,
    leads,
    items: storeItems,
    warehouseStockByItem,
    storeStockByItem,
    deliveryChallans,
    samples,
    finalOrders,
    createFinalOrderFromDcs,
    previewFinalOrder,
    saveSalesOrder,
    recordLifecycleActivity,
  } = useCrmStore();

  const draftKey = `${REGULAR_SLIP_DRAFT_PREFIX}${salesOrder.id}`;
  const [shortageItemIds, setShortageItemIds] = React.useState<string[]>([]);
  const [regularDraft, setRegularDraft] = React.useState<RegularSlip | null>(null);
  const [openRegularSlipId, setOpenRegularSlipId] = React.useState<string | null>(null);
  const submittedRegularSlips = finalOrders.filter((order) => order.salesOrderId === salesOrder.id && order.regularSlip);
  const selectedRegularOrder = submittedRegularSlips.find((order) => order.regularSlip?.id === openRegularSlipId);
  const selectedRegularSlip = selectedRegularOrder?.regularSlip ??
    (regularDraft?.id === openRegularSlipId ? regularDraft : null);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (!saved) return;
      const draft = JSON.parse(saved) as RegularSlip | null;
      if (draft && Array.isArray(draft.lines)) setRegularDraft({ ...draft, id: "" });
    } catch {
      // A missing or unreadable browser draft can be recreated from the order.
    }
  }, [draftKey]);

  const saveRegularDraft = React.useCallback((draft: RegularSlip | null) => {
    setRegularDraft(draft);
    try {
      if (draft) window.localStorage.setItem(draftKey, JSON.stringify(draft));
      else window.localStorage.removeItem(draftKey);
    } catch {
      if (draft) toast.error("This browser could not save the Regular Slip draft.");
    }
  }, [draftKey]);

  const [activeTab, setActiveTab] = React.useState("details");
  const unissuedTableRef = React.useRef<HTMLDivElement>(null);
  const quickLinksRef = React.useRef<HTMLElement>(null);

  React.useLayoutEffect(() => {
    const table = unissuedTableRef.current;
    const quickLinks = quickLinksRef.current;
    if (activeTab !== "order" || !table || !quickLinks) return;

    const fitQuickLinks = () => {
      const { marginBottom } = getComputedStyle(quickLinks);
      const available = table.getBoundingClientRect().top - quickLinks.getBoundingClientRect().top;
      quickLinks.style.setProperty("--quick-links-height", `${Math.max(0, available - parseFloat(marginBottom))}px`);
    };

    fitQuickLinks();
    const observer = new ResizeObserver(fitQuickLinks);
    observer.observe(table);
    if (table.parentElement) observer.observe(table.parentElement);
    observer.observe(quickLinks);
    return () => {
      observer.disconnect();
      quickLinks.style.removeProperty("--quick-links-height");
    };
  }, [activeTab]);

  const { approvedOrderId, setApprovedOrderId, setBillingSelectionOrderId } = React.useContext(SalesOrderEditContext);
  const editApproved = approvedOrderId === salesOrder.id;
  const [hasUnsavedEdits, setHasUnsavedEdits] = React.useState(false);
  const markEdited = () => {
    setHasUnsavedEdits(true);
    window.dispatchEvent(new CustomEvent("form-dirty-change", { detail: { dirty: true } }));
  };
  const isEditable = salesOrder.status === "Draft" || (salesOrder.status === "Confirmed" && editApproved);

  useOpenFollowUp(React.useCallback(() => setActiveTab("timeline"), []));

  React.useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "ledgers") setActiveTab(tab);
  }, []);

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    window.addEventListener("open-material-return", onOpenPayment);
    return () => {
      window.removeEventListener("open-record-payment", onOpenPayment);
      window.removeEventListener("open-material-return", onOpenPayment);
    };
  }, []);

  const matchedCustomer = customers.find(
    (c) => c.name === salesOrder.partyName
  );
  const matchedLead = leads.find((l) => l.name === salesOrder.partyName);

  const [partyValue, setPartyValue] = React.useState<string>(
    matchedCustomer
      ? `customer:${matchedCustomer.id}`
      : matchedLead
        ? `lead:${matchedLead.id}`
        : ""
  );
  const [salesExecutive, setSalesExecutive] = React.useState(
    salesOrder.salesExecutive
  );
  const [backupExecutive, setBackupExecutive] = React.useState(
    salesOrder.backupExecutive ?? matchedCustomer?.backupExecutive ?? matchedLead?.backupExecutive ?? ""
  );
  const slips: SalesSlip[] = React.useMemo(() => {
    const dcSlips: SalesSlip[] = deliveryChallans
      .filter((dc) => dc.salesOrderId === salesOrder.id)
      .map((dc) => ({
        id: dc.id,
        type: "DC Slip",
        facility: dc.items.some((i) => i.storeQty > 0) ? "Store" : "Warehouse",
        items: [...dc.items.map((it) => {
          const itemObj = storeItems.find((s) => s.id === it.itemId);
          return {
            name: itemObj?.itemName ?? it.itemId,
            qty: String(it.qty),
            uom: itemObj?.uom ?? "PCS",
            warehouseQty: String(it.warehouseQty),
            storeQty: String(it.storeQty),
          };
        }), ...(dc.services ?? []).map((service) => ({
          name: storeItems.find((item) => item.id === service.itemId)?.itemName ?? service.itemId,
          qty: "0", uom: "—", warehouseQty: "0", storeQty: "0", service,
        }))],
      }));
    const sampleSlips: SalesSlip[] = samples
      .filter((smp) => smp.salesOrderId === salesOrder.id)
      .map((smp) => ({
        id: smp.id,
        type: "Sample Slip",
        facility: smp.items.some((i) => i.storeQty > 0) ? "Store" : "Warehouse",
        items: [...smp.items.map((it) => {
          const itemObj = storeItems.find((s) => s.id === it.itemId);
          return {
            name: itemObj?.itemName ?? it.itemId,
            qty: String(it.qty),
            uom: itemObj?.uom ?? "PCS",
            warehouseQty: String(it.warehouseQty),
            storeQty: String(it.storeQty),
          };
        }), ...(smp.services ?? []).map((service) => ({
          name: storeItems.find((item) => item.id === service.itemId)?.itemName ?? service.itemId,
          qty: "0", uom: "—", warehouseQty: "0", storeQty: "0", service,
        }))],
      }));
    return [...dcSlips, ...sampleSlips];
  }, [deliveryChallans, salesOrder.id, samples, storeItems]);
  const [activeSlip, setActiveSlip] = React.useState<SalesSlip | null>(null);
  const [selectedSlipIds, setSelectedSlipIds] = React.useState<string[]>([]);
  const billableDcIds = deliveryChallans
    .filter((dc) => dc.salesOrderId === salesOrder.id && dc.status !== "Cancelled" &&
      dc.status !== "Returned" && (hasUnbilledServices(dc) || dc.items.some((line) => line.qty > line.returnedQty + line.billedQty)))
    .map((dc) => dc.id);
  const billableSampleIds = samples
    .filter((sample) => sample.salesOrderId === salesOrder.id && sample.status !== "Returned" &&
      (hasUnbilledServices(sample) || sample.items.some((line) => line.qty > line.returnedQty + (line.finalOrderQty ?? 0))))
    .map((sample) => sample.id);
  const billableSlipIds = [...billableDcIds, ...billableSampleIds];
  const selectedBillableSlipIds = selectedSlipIds.filter((id) => billableSlipIds.includes(id));
  const hasSelectedBillableSlips = selectedBillableSlipIds.length > 0;
  const selectedSlips: SlipBillingSelection = {
    dcIds: selectedBillableSlipIds.filter((id) => billableDcIds.includes(id)),
    sampleIds: selectedBillableSlipIds.filter((id) => billableSampleIds.includes(id)),
  };
  const [selectedUnissuedItems, setSelectedUnissuedItems] = React.useState<FinalOrderLineItem[]>([]);
  const [selectedUnissuedCount, setSelectedUnissuedCount] = React.useState(0);
  const hasSelectedCartRows = selectedUnissuedCount > 0;
  const onRegularSelectionChange = React.useCallback((selection: FinalOrderLineItem[], selectedRowCount: number) => {
    setSelectedUnissuedItems((current) => JSON.stringify(current) === JSON.stringify(selection) ? current : selection);
    setSelectedUnissuedCount(selectedRowCount);
  }, []);
  const hasBillingSelection = hasSelectedCartRows || hasSelectedBillableSlips;
  React.useLayoutEffect(() => {
    if (!hasBillingSelection) return;
    setBillingSelectionOrderId(salesOrder.id);
    return () => setBillingSelectionOrderId((current) => current === salesOrder.id ? null : current);
  }, [hasBillingSelection, salesOrder.id, setBillingSelectionOrderId]);
  const slipCards = slips.map((slip) => {
    const dc = deliveryChallans.find((record) => record.id === slip.id);
    const sample = samples.find((record) => record.id === slip.id);
    const billed = dc
      ? dc.status !== "Cancelled" && !hasUnbilledServices(dc) &&
        (dc.servicesBilled || dc.items.some((line) => line.billedQty > 0)) &&
        dc.items.every((line) => line.billedQty + line.returnedQty >= line.qty)
      : Boolean(sample && !hasUnbilledServices(sample) &&
        (sample.servicesBilled || sample.items.some((line) => (line.finalOrderQty ?? 0) > 0)) &&
        sample.items.every((line) => (line.finalOrderQty ?? 0) + line.returnedQty >= line.qty));
    const status = billed ? "Billed" : dc?.status ?? (sample?.status === "Converted" ? "Issued" : sample?.status) ?? "Issued";
    return {
      billed,
      card: (
        <div key={slip.id} className="relative">
          {billableSlipIds.includes(slip.id) && (
            <Checkbox
              aria-label={`Select ${slip.id} for billing`}
              checked={selectedBillableSlipIds.includes(slip.id)}
              onCheckedChange={(checked) => setSelectedSlipIds((current) =>
                checked === true ? [...new Set([...current, slip.id])] : current.filter((id) => id !== slip.id)
              )}
              className="absolute right-2 top-2 z-10"
            />
          )}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-pressed={activeSlip?.id === slip.id}
          onClick={() => {
            setOpenRegularSlipId(null);
            setActiveSlip((current) => current?.id === slip.id ? null : slip);
          }}
          className={`flex w-full min-w-0 flex-col gap-1 rounded-lg border px-3 py-2 text-left text-xs transition-colors aria-pressed:ring-2 aria-pressed:ring-current ${billableSlipIds.includes(slip.id) ? "pr-9" : ""} ${slip.type === "DC Slip"
            ? "border-pink-800/20 bg-pink-100 text-pink-800 hover:bg-pink-200 dark:border-pink-400/45 dark:bg-pink-950 dark:text-pink-300"
            : "border-cyan-800/20 bg-cyan-100 text-cyan-800 hover:bg-cyan-200 dark:border-cyan-400/45 dark:bg-cyan-950 dark:text-cyan-300"}`}
        >
          <span className="font-semibold">{slip.id}</span>
          <span>{slip.type} · {status}</span>
        </button>
        </div>
      ),
    };
  });
  const unbilledSlipCards = slipCards.filter((entry) => !entry.billed);
  const canReviewSelectedSlips = hasSelectedBillableSlips && !hasUnsavedEdits;
  const hasCombinedSelection = hasSelectedBillableSlips && selectedUnissuedItems.length > 0;

  const regularCard = (slip: RegularSlip, billed: boolean) => (
    <button
      key={slip.id}
      type="button"
      aria-haspopup="dialog"
      aria-pressed={openRegularSlipId === slip.id}
      onClick={() => {
        setActiveSlip(null);
        setOpenRegularSlipId((current) => current === slip.id ? null : slip.id);
      }}
      className="flex w-full min-w-0 flex-col gap-1 rounded-lg border border-indigo-800/20 bg-indigo-100 px-3 py-2 text-left text-xs text-indigo-800 transition-colors hover:bg-indigo-200 aria-pressed:ring-2 aria-pressed:ring-current dark:border-indigo-400/45 dark:bg-indigo-950 dark:text-indigo-300"
    >
      <span className="font-semibold">{slip.id}</span>
      <span>Regular Slip · {billed ? "Billed" : "Open"}</span>
    </button>
  );
  const [orderItems, setOrderItems] = React.useState<SalesCartRow[]>(() =>
    salesOrder?.items?.length
      ? salesOrder.items.map((it) => ({
          id: it.id,
          item: it.itemId,
          qty: String(it.qty),
          accessoryQuantities: it.accessoryQuantities,
          price: String(it.rate),
          remarks: it.remarks,
          fromQuotation: Boolean(salesOrder.quotationId),
        }))
      : []
  );

  type BillingInput = Parameters<typeof previewFinalOrder>[0];
  const [billingReview, setBillingReview] = React.useState<{
    input: BillingInput;
    lines: FinalOrderLineItem[];
    slipIds: string[];
    amounts: Record<string, string>;
    lockServiceAmounts: boolean;
    notice?: string;
    commit: (input: BillingInput) => boolean;
  } | null>(null);

  const requestBillingReview = React.useCallback((
    input: BillingInput,
    commit: (input: BillingInput) => boolean,
  ) => {
    const preview = previewFinalOrder(input);
    if (preview.error) {
      toast.error(preview.error);
      return;
    }
    setBillingReview({
      input,
      lines: preview.billedItems,
      slipIds: [...(input.dcIds ?? []), ...(input.sampleIds ?? [])],
      amounts: Object.fromEntries(preview.billedItems.filter((line) => line.nonStock).map((line) => [line.itemId, String(line.rate)])),
      lockServiceAmounts: preview.lockServiceAmounts,
      commit,
    });
  }, [previewFinalOrder]);

  function confirmBillingReview(amounts: Record<string, number>) {
    if (!billingReview || hasUnsavedEdits) return;
    const latest = previewFinalOrder(billingReview.input);
    if (latest.error) {
      toast.error(latest.error);
      return;
    }
    if (latest.lockServiceAmounts !== billingReview.lockServiceAmounts ||
      JSON.stringify(latest.billedItems) !== JSON.stringify(billingReview.lines)) {
      setBillingReview({
        ...billingReview,
        lines: latest.billedItems,
        amounts: Object.fromEntries(latest.billedItems.filter((line) => line.nonStock).map((line) => [line.itemId, String(line.rate)])),
        lockServiceAmounts: latest.lockServiceAmounts,
        notice: "Billable items have changed. Review the updated lines before continuing.",
      });
      return;
    }
    const input = latest.lockServiceAmounts
      ? billingReview.input
      : { ...billingReview.input, serviceAmounts: amounts };
    if (billingReview.commit(input)) setBillingReview(null);
  }

  function billSlips(selection: SlipBillingSelection) {
    if ((!selection.dcIds.length && !selection.sampleIds.length) || hasUnsavedEdits) return;
    requestBillingReview({
      billingScope: "Slip",
      salesOrderId: salesOrder.id,
      quotationId: salesOrder.quotationId,
      partyName: salesOrder.partyName,
      salesExecutive: salesOrder.salesExecutive,
      ...selection,
    }, (input) => {
      const result = createFinalOrderFromDcs(input);
      if (result.error || !result.finalOrder) {
        toast.error(result.error || "Unable to bill selected slips.");
        return false;
      }
      setSelectedSlipIds([]);
      setActiveSlip(null);
      if (result.salesOrderSubmitted) setApprovedOrderId(null);
      toast.success(result.salesOrderSubmitted
        ? `Submitted ${salesOrder.id} and created Draft Final Order (${result.finalOrder.id}).`
        : `Created Draft Final Order ${result.finalOrder.id} for the selected slips.`);
      return true;
    });
  }

  const partyOptions = React.useMemo(() => {
    const custOpts = customers.map((c) => ({
      value: `customer:${c.id}`,
      label: c.name,
    }));
    const leadOpts = leads.filter((l) => l.status === "Open").map((l) => ({
      value: `lead:${l.id}`,
      label: l.name,
    }));
    return [...custOpts, ...leadOpts];
  }, [customers, leads]);

  const selectedParty = React.useMemo(() => {
    if (!partyValue) return null;
    const [kind, id] = partyValue.split(":");
    if (kind === "customer") {
      const c = customers.find((item) => item.id === id);
      return c ? { mobile: c.mobile, type: c.type } : null;
    }
    const l = leads.find((item) => item.id === id);
    return l ? { mobile: l.mobile, type: l.type } : null;
  }, [partyValue, customers, leads]);

  const executiveOptions = [
    { value: "Vikram Desai", label: "Vikram Desai" },
    { value: "Neha Kulkarni", label: "Neha Kulkarni" },
    { value: "Siddharth Rao", label: "Siddharth Rao" },
    { value: "Ananya Sharma", label: "Ananya Sharma" },
  ];

  React.useEffect(() => {
    if (!isEditable) return;

    function persistOrder(status: "Draft" | "Confirmed") {
      if (!partyValue || !salesExecutive) {
        toast.error("Select a party and sales executive before saving.");
        return;
      }
      const lines = salesCartOrderLines(orderItems, storeItems);
      if (!lines) return;
      const partyName = partyOptions.find((party) => party.value === partyValue)?.label ?? salesOrder.partyName;
      saveSalesOrder({ ...salesOrder, partyName, salesExecutive, backupExecutive, status, items: lines }, salesOrder.id);
      if (status === "Confirmed" && salesOrder.status === "Draft") {
        recordLifecycleActivity(salesOrder.id, "Sales Order", "confirmed");
      }
      setHasUnsavedEdits(false);
      window.dispatchEvent(new CustomEvent("form-dirty-change", { detail: { dirty: false } }));
      toast.success(status !== salesOrder.status ? "Sales Order confirmed." : "Sales Order saved.");
    }

    const save = () => persistOrder(salesOrder.status === "Confirmed" ? "Confirmed" : "Draft");
    const confirm = () => {
      if (salesOrder.status === "Draft") persistOrder("Confirmed");
    };
    window.addEventListener("save-sales-order", save);
    window.addEventListener("confirm-sales-order", confirm);
    return () => {
      window.removeEventListener("save-sales-order", save);
      window.removeEventListener("confirm-sales-order", confirm);
    };
  }, [isEditable, salesOrder, partyValue, salesExecutive, backupExecutive, orderItems, storeItems, partyOptions, saveSalesOrder, recordLifecycleActivity]);

  const getBillingInput = React.useCallback(() => {
    const linkedDcs = deliveryChallans.filter(
      (dc) => dc.salesOrderId === salesOrder.id && dc.status !== "Cancelled" && dc.status !== "Returned"
    );
    const linkedSamples = samples.filter(
      (sample) => sample.salesOrderId === salesOrder.id && sample.status !== "Returned"
    );
    const dcIdsWithRemainingFinalOrderQty = linkedDcs
      .filter(
        (dc) =>
          hasUnbilledServices(dc) || dc.items.some((l) => l.qty - l.returnedQty - l.billedQty > 0)
      )
      .map((dc) => dc.id);
    const sampleIdsWithRemainingFinalOrderQty = linkedSamples
      .filter(
        (sample) =>
          hasUnbilledServices(sample) || sample.items.some(
            (line) => line.qty - line.returnedQty - (line.finalOrderQty ?? 0) > 0
          )
      )
      .map((sample) => sample.id);
    return {
      billingScope: "Sales Order" as const,
      salesOrderId: salesOrder.id,
      quotationId: salesOrder.quotationId,
      partyName: salesOrder.partyName,
      salesExecutive,
      dcIds:
        dcIdsWithRemainingFinalOrderQty.length > 0
          ? dcIdsWithRemainingFinalOrderQty
          : undefined,
      sampleIds:
        sampleIdsWithRemainingFinalOrderQty.length > 0
          ? sampleIdsWithRemainingFinalOrderQty
          : undefined,
    };
  }, [deliveryChallans, samples, salesExecutive, salesOrder]);

  const getRegularBillingInput = React.useCallback((requestedItems?: FinalOrderLineItem[], selectedSlips?: SlipBillingSelection) => {
    if (!requestedItems) return getBillingInput();
    return {
      billingScope: "Slip" as const,
      salesOrderId: salesOrder.id,
      quotationId: salesOrder.quotationId,
      partyName: salesOrder.partyName,
      salesExecutive: salesOrder.salesExecutive,
      directItems: requestedItems,
      ...selectedSlips,
    };
  }, [getBillingInput, salesOrder]);

  const getExpressDraftServices = React.useCallback((
    preview: ReturnType<typeof previewFinalOrder>,
    previous?: SlipServiceItem[],
  ): SlipServiceItem[] | undefined => {
    const services = preview.directServiceIds
      .map((itemId) => previous?.find((service) => service.itemId === itemId) ?? ({
        itemId,
        accessories: preview.lines.filter((line) => line.parentItemId === itemId).map((line) => ({
          itemId: line.itemId, warehouseQty: 0, storeQty: 0,
        })),
      }));
    return services.length ? services : undefined;
  }, []);

  const refreshRegularDraft = React.useCallback((lines: RegularSlip["lines"], requestedItems?: FinalOrderLineItem[], selectedSlips?: SlipBillingSelection, services?: SlipServiceItem[], reuseDraft = true): RegularSlip => {
    const previous = reuseDraft ? regularDraft : null;
    const sameBillingMode = Boolean(previous?.requestedItems) === Boolean(requestedItems);
    const draftLines = prepareRegularSlipDraftLines(lines, sameBillingMode ? previous?.lines : undefined);
    if (previous && JSON.stringify(previous.requestedItems) === JSON.stringify(requestedItems) &&
      JSON.stringify(previous.selectedSlips) === JSON.stringify(selectedSlips) &&
      JSON.stringify(previous.services) === JSON.stringify(services) &&
      !previous.excludedDirectItemIds && previous.lines.length === lines.length &&
      draftLines.every((line, index) => line === previous.lines[index])) {
      return previous;
    }
    return {
      id: "",
      requestedItems,
      selectedSlips,
      services,
      lines: draftLines,
    };
  }, [regularDraft]);

  React.useEffect(() => {
    if (!regularDraft || regularDraft.requestedItems || hasUnsavedEdits || activeTab !== "order" || openRegularSlipId !== regularDraft.id ||
      (salesOrder.status !== "Confirmed" && salesOrder.status !== "Submitted")) return;
    const preview = previewFinalOrder({ ...getRegularBillingInput(), services: regularDraft.services });
    if (preview.error) return;
    const services = getExpressDraftServices(preview, regularDraft.services);
    const lines = services?.length ? preview.lines.filter((line) => !line.parentItemId) : preview.lines;
    const refreshed = refreshRegularDraft(lines, undefined, regularDraft.selectedSlips, services);
    if (refreshed !== regularDraft) saveRegularDraft(refreshed);
  }, [activeTab, openRegularSlipId, regularDraft, hasUnsavedEdits, salesOrder.status,
    getRegularBillingInput, getExpressDraftServices, previewFinalOrder, refreshRegularDraft, saveRegularDraft]);

  const handleRegularSlip = React.useCallback((advanceToReview = false, selectedItems?: FinalOrderLineItem[], issuedSlips?: SlipBillingSelection): void => {
    if (hasUnsavedEdits) {
      toast.error("Save your Sales Order edits before submitting.");
      return;
    }
    if (
      !partyValue ||
      !selectedParty?.mobile ||
      !selectedParty?.type ||
      !salesExecutive ||
      !orderItems.some((r) => r.item && (Number(r.qty) || 0) > 0)
    ) {
      toast.error(
        "Please fill all mandatory fields (Party Name, Sales Executive, and at least one item) before submitting."
      );
      return;
    }
    const requestedItems = advanceToReview ? regularDraft?.requestedItems : selectedItems;
    const slipsToBill = advanceToReview ? regularDraft?.selectedSlips : issuedSlips;
    let partialDraft: RegularSlip | undefined;
    let actualItems = requestedItems;
    if (advanceToReview && regularDraft && requestedItems) {
      const actualLines = regularDraft.lines.map((line) => ({
        ...line,
        qty: Number((line.warehouseQty + line.storeQty).toFixed(10)),
      }));
      if (actualLines.some((line, index) =>
        !Number.isFinite(line.qty) || line.warehouseQty < 0 || line.storeQty < 0 ||
        line.qty > regularDraft.lines[index].qty + 1e-8
      )) {
        toast.error("Enter quantities within the pending quantity for each item.");
        return;
      }
      const positiveLines = actualLines.filter((line) => line.qty > 0);
      if (actualLines.length && !positiveLines.length) {
        toast.error("Enter a quantity to issue from Warehouse or Store.");
        return;
      }
      actualItems = positiveLines.flatMap((line) => {
        const item = requestedItems.find((entry) => entry.itemId === line.itemId);
        return item ? [{ ...item, qty: line.qty }] : [];
      });
      const serviceItems = requestedItems.filter((item) => item.nonStock);
      if (actualItems.length !== positiveLines.length || (!actualItems.length && !serviceItems.length && !slipsToBill?.dcIds.length && !slipsToBill?.sampleIds.length)) {
        toast.error("Enter a quantity to issue and bill.");
        return;
      }
      actualItems = [...actualItems, ...serviceItems];
      partialDraft = { ...regularDraft, lines: positiveLines };
    }
    const billingInput = {
      // Checked slips are already issued. Include them only when moving to billing review.
      ...getRegularBillingInput(actualItems, advanceToReview ? slipsToBill : undefined),
      services: advanceToReview ? regularDraft?.services : undefined,
    };
    const hasTaggedAccessories = advanceToReview && regularDraft?.services?.some((service) => service.accessories.length > 0);
    const preview = previewFinalOrder({
      ...billingInput,
      ...(hasTaggedAccessories ? { regularSlip: partialDraft ?? regularDraft ?? undefined } : {}),
    });
    if (preview.error) {
      toast.error(preview.error);
      return;
    }

    const requiredByItem = new Map<string, number>();
    for (const { itemId, qty } of preview.lines) {
      requiredByItem.set(itemId, (requiredByItem.get(itemId) ?? 0) + qty);
    }
    const shortages = [...requiredByItem].filter(([id, required]) =>
      required - ((warehouseStockByItem[id] ?? 0) + (storeStockByItem[id] ?? 0)) > 1e-8
    ).map(([id]) => id);
    setShortageItemIds(shortages);
    if (shortages.length && (!requestedItems || advanceToReview)) {
      setActiveSlip(null);
      setOpenRegularSlipId(null);
      setActiveTab("order");
      toast.error("Insufficient stock. Resolve the highlighted shortages in the Sales Cart before submitting.");
      return;
    }

    const savedServices = advanceToReview && JSON.stringify(regularDraft?.requestedItems) === JSON.stringify(requestedItems)
      ? regularDraft?.services
      : undefined;
    const draftServices = requestedItems
      ? advanceToReview
        ? regularDraft?.services
        : requestedItems.filter((item) => item.nonStock).map((item) =>
          savedServices?.find((service) => service.itemId === item.itemId) ?? { itemId: item.itemId, accessories: [] })
      : getExpressDraftServices(preview, savedServices);
    const draftLines = draftServices?.length ? preview.lines.filter((line) => !line.parentItemId) : preview.lines;
    const draft = partialDraft ?? refreshRegularDraft(draftLines, requestedItems, slipsToBill, draftServices?.length ? draftServices : undefined, advanceToReview);
    if (!advanceToReview || (!partialDraft && draft !== regularDraft)) {
      if (draft !== regularDraft) saveRegularDraft(draft);
      setActiveSlip(null);
      setOpenRegularSlipId(draft.id);
      setActiveTab("order");
      if (advanceToReview) toast.info("The quantities changed. Review the updated Regular Slip.");
      return;
    }

    requestBillingReview({ ...billingInput, regularSlip: draft }, (input) => {
      const { finalOrder, salesOrderSubmitted, error } = createFinalOrderFromDcs(input);
      if (error || !finalOrder) {
        toast.error(error || "Unable to create Final Order.");
        return false;
      }

      if (salesOrderSubmitted) setApprovedOrderId(null);

      const finalOrderQtyByItem = new Map<string, number>();
      for (const line of finalOrder.items ?? []) {
        finalOrderQtyByItem.set(line.itemId, (finalOrderQtyByItem.get(line.itemId) ?? 0) + line.qty);
      }
      setOrderItems((prev) =>
        prev.map((row) => ({
          ...row,
          finalOrderQty: (row.finalOrderQty ?? 0) + (finalOrderQtyByItem.get(row.item) ?? 0),
        }))
      );

      saveRegularDraft(null);
      if (slipsToBill) setSelectedSlipIds([]);
      setOpenRegularSlipId(finalOrder.regularSlip?.id ?? null);
      toast.success(
        salesOrderSubmitted
          ? `Submitted ${salesOrder.id} and created Draft Final Order (${finalOrder.id}).`
          : `Created Draft Final Order ${finalOrder.id}.`
      );
      return true;
    });
  }, [
    createFinalOrderFromDcs,
    previewFinalOrder,
    requestBillingReview,
    warehouseStockByItem,
    storeStockByItem,
    regularDraft,
    saveRegularDraft,
    refreshRegularDraft,
    getRegularBillingInput,
    getExpressDraftServices,
    hasUnsavedEdits,
    setApprovedOrderId,
    orderItems,
    partyValue,
    salesExecutive,
    salesOrder,
    selectedParty,
  ]);

  React.useEffect(() => {
    const openRegularSlip = () => {
      if (!hasBillingSelection) handleRegularSlip();
    };
    window.addEventListener("submit-sales-order", openRegularSlip);
    return () => window.removeEventListener("submit-sales-order", openRegularSlip);
  }, [handleRegularSlip, hasBillingSelection]);

  function closeRegularSlip() {
    if (billingReview) return;
    if (!selectedRegularOrder) saveRegularDraft(null);
    setOpenRegularSlipId(null);
  }

  const regularSlipEditor = selectedRegularSlip && (
    <RegularSlipEditor
      slip={selectedRegularSlip}
      isSubmitted={Boolean(selectedRegularOrder)}
      inDialog
      billingItems={selectedRegularOrder?.items}
      onChange={saveRegularDraft}
      onReview={() => handleRegularSlip(true)}
      onClose={closeRegularSlip}
    />
  );

  const issuedUnbilledPanel = (
    <section aria-label="Issued and Unbilled" className="flex min-h-0 min-w-0 flex-col rounded-lg border border-border/60 bg-background/35 p-3 backdrop-blur-md lg:flex-1 lg:pt-6">
      <div className="flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Issued and Unbilled</h3>
        {billableSlipIds.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant={canReviewSelectedSlips ? "saveSubmit" : "outline"}
            className="text-xs"
            disabled={!canReviewSelectedSlips}
            onClick={() => {
              if (hasCombinedSelection) {
                handleRegularSlip(false, selectedUnissuedItems, selectedSlips);
              } else {
                billSlips(selectedSlips);
              }
            }}
          >
            {hasCombinedSelection ? "Combine Billing" : "Review Billing"}
          </Button>
        )}
      </div>
      <div className="mt-3 flex shrink-0 items-center gap-2 border-t border-border/60 pt-3">
        <h4 className="text-xs font-semibold">Slips</h4>
        <Checkbox
          aria-label="Select all unbilled slips"
          disabled={!billableSlipIds.length}
          checked={billableSlipIds.length > 0 && selectedBillableSlipIds.length === billableSlipIds.length}
          indeterminate={selectedBillableSlipIds.length > 0 && selectedBillableSlipIds.length < billableSlipIds.length}
          onCheckedChange={(checked) => setSelectedSlipIds(checked === true ? billableSlipIds : [])}
        />
        {hasSelectedBillableSlips && hasSelectedCartRows && (
          <p role="status" className="text-xs text-muted-foreground">
            {selectedBillableSlipIds.length} {selectedBillableSlipIds.length === 1 ? "slip" : "slips"}, {selectedUnissuedCount} unissued {selectedUnissuedCount === 1 ? "item" : "items"} selected
          </p>
        )}
      </div>
      <div className="mt-2 flex min-h-12 max-h-56 flex-col gap-2 overflow-y-auto overscroll-contain p-0.5 [&>*]:shrink-0 lg:min-h-0 lg:max-h-none lg:flex-1">
        {unbilledSlipCards.map((entry) => entry.card)}
      </div>
    </section>
  );

  return (
    <>
      <div className={`w-full min-w-0 space-y-5 ${activeTab !== "order" ? "lg:pr-56" : ""}`}>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList variant="line">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="order">Sales Cart</TabsTrigger>
            <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
            <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4">
            <fieldset
              disabled={!isEditable}
              className="grid max-w-2xl grid-cols-1 gap-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md sm:grid-cols-2 [&_button:disabled]:!opacity-100 [&_input:disabled]:!bg-background/35 [&_input:disabled]:!text-foreground [&_input:disabled]:!opacity-100"
            >
              <div className="space-y-2">
                <Label>
                  Party Name <span className="text-destructive">*</span>
                </Label>
                <SearchableSelect
                  groups={[
                    {
                      label: "Customers",
                      options: partyOptions.filter((option) =>
                        option.value.startsWith("customer:")
                      ),
                    },
                    {
                      label: "Leads",
                      options: partyOptions.filter((option) =>
                        option.value.startsWith("lead:")
                      ),
                    },
                  ]}
                  value={partyValue}
                  onValueChange={(value) => {
                    setPartyValue(value);
                    markEdited();
                  }}
                  placeholder="Select customer or lead"
                />
              </div>

              <div className="space-y-2">
                <Label>
                  Mobile Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  readOnly
                  value={selectedParty?.mobile ?? ""}
                  placeholder="Auto-populated from Party"
                />
              </div>

              <div className="space-y-2">
                <Label>
                  Type <span className="text-destructive">*</span>
                </Label>
                <Input
                  readOnly
                  value={selectedParty?.type ?? ""}
                  placeholder="Auto-populated from Party"
                />
              </div>

              <div className="space-y-2">
                <Label>
                  Sales Executive <span className="text-destructive">*</span>
                </Label>
                <SearchableSelect
                  options={executiveOptions}
                  value={salesExecutive}
                  onValueChange={(value) => {
                    setSalesExecutive(value);
                    markEdited();
                  }}
                  placeholder="Select executive"
                />
              </div>

              <div className="space-y-2">
                <Label>Backup Executive</Label>
                <SearchableSelect
                  options={executiveOptions}
                  value={backupExecutive}
                  onValueChange={(value) => {
                    setBackupExecutive(value);
                    markEdited();
                  }}
                  placeholder="Select backup executive"
                />
              </div>
            </fieldset>
          </TabsContent>

          <TabsContent value="order" className="mt-4 w-full min-w-0 max-w-full">
            <SalesCartEditor
              unissuedTableRef={unissuedTableRef}
              billingPanels={{
                unbilled: issuedUnbilledPanel,
                billed: (
                  <section aria-label="Issued and Billed" className="flex min-w-0 flex-col rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
                    <h3 className="shrink-0 text-sm font-semibold">Issued and Billed</h3>
                    <div className="mt-3 grid min-h-12 max-h-56 grid-cols-1 content-start gap-2 overflow-y-auto overscroll-contain p-0.5 sm:grid-cols-2 xl:grid-cols-4">
                      {slipCards.filter((entry) => entry.billed).map((entry) => entry.card)}
                      {submittedRegularSlips.flatMap((order) => order.regularSlip ? [regularCard(order.regularSlip, true)] : [])}
                    </div>
                  </section>
                ),
              }}
              shortageItemIds={shortageItemIds}
              onRegularSelectionChange={onRegularSelectionChange}
              onBillSlips={billSlips}
              onCreateRegularSlip={(selectedItems) => handleRegularSlip(false, selectedItems)}
              billingReviewOpen={Boolean(billingReview)}
              rows={orderItems}
              onChangeRows={(update) => {
                setOrderItems(update);
                if (isEditable) markEdited();
              }}
              onSlipRowsChange={setOrderItems}
              recordId={salesOrder.id}
              disableAdd={!isEditable}
              locked={!isEditable}
              canCreateSlips={!hasUnsavedEdits && salesOrder.status !== "Draft"}
              activeSlipFilter={activeSlip}
              onClearSlipFilter={() => {
                setActiveSlip(null);
              }}
            />
          </TabsContent>

          <TabsContent value="timeline" className="mt-4">
            <ActivityTimeline
              stage="Sales Order"
              recordId={salesOrder.id}
              recordHref={`/dashboard/selling/sales-order/${salesOrder.id}`}
            />
          </TabsContent>

          <TabsContent value="ledgers" keepMounted className="mt-4">
            <LedgersTab
              salesOrderId={salesOrder.id}
              quotationId={salesOrder.quotationId}
              enquiryId={salesOrder.enquiryId}
              partyName={salesOrder.partyName}
              slips={slips}
            />
          </TabsContent>
        </Tabs>
      </div>

      <aside ref={quickLinksRef} className={`hidden min-w-0 lg:absolute lg:top-6 lg:right-8 lg:z-40 lg:block ${activeTab === "order" ? "lg:mb-4 lg:h-[var(--quick-links-height)] lg:w-72" : "lg:w-48"}`}>
          <div className="flex max-h-full min-h-0 flex-col border-l border-border/60 pl-4">
            <h2 className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Links
            </h2>
            <nav className={`flex min-h-0 flex-col gap-0.5 overflow-y-auto ${activeTab === "order" ? "" : "max-h-32"}`}>
              {salesOrder.quotationId && (
                <Link
                  href={`/dashboard/selling/quotation/${salesOrder.quotationId}`}
                  className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <span>{salesOrder.quotationId}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                </Link>
              )}
              {finalOrders
                .filter((order) => order.salesOrderId === salesOrder.id)
                .map((order) => (
                  <Link
                    key={order.id}
                    href={`/dashboard/selling/final-order/${order.id}`}
                    className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <span>{order.id}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </Link>
                ))}
            </nav>
          </div>
      </aside>
      <SlipCreationDialog
        title={selectedRegularOrder ? `Regular Slip ${selectedRegularOrder.regularSlip?.id}` : "New REG"}
        open={Boolean(selectedRegularSlip && !billingReview)}
        onClose={closeRegularSlip}
      >
        {regularSlipEditor}
      </SlipCreationDialog>
      <BillingReviewDialog
        review={billingReview}
        disabled={hasUnsavedEdits}
        backToAllocation={Boolean(billingReview?.input.regularSlip)}
        lockServiceAmounts={billingReview?.lockServiceAmounts ?? false}
        onClose={() => setBillingReview(null)}
        onAmountChange={(itemId, value) => setBillingReview((current) => current && ({
          ...current, amounts: { ...current.amounts, [itemId]: value },
        }))}
        onConfirm={confirmBillingReview}
      />

    </>
  );
}

export default function SalesOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { salesOrders, hydrated } = useCrmStore();
  const salesOrder = salesOrders.find((s) => s.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={salesOrder}>
      {(record) => <SalesOrderDetailContent key={record.id} salesOrder={record} />}
    </StoreRecordGate>
  );
}
