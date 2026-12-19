"use client";

import { validateUomQuantity } from "@/lib/sales-lifecycle-engine";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowUpRight, PanelRightOpen, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ActivityTimeline, useOpenFollowUp } from "@/components/sales/activity-timeline";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import {
  useQuotationMockItemCreation,
  useQuotationQuickLink,
} from "@/components/crm/enquiry-creation-navigation";
import {
  QuotationItemsEditor,
  type QuotationItemRow,
} from "@/components/selling/quotation-items-editor";
import { ItemCombobox } from "@/components/stock/item-combobox";
import { PriceListDrawer } from "@/components/stock/price-list-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";
import {
  getQuotationSubmissionBlockMessage,
  getQuotationSubmissionBlockReason,
  getQuotationSalesOrderItems,
  quotationAccessoryQuantities,
  isMockQuotationItemId,
  resolveConvertedQuotationItemId,
  type QuotationSubmissionBlockReason,
  type Quotation,
} from "@/lib/quotations-data";

interface QuotationDraft {
  activeTab: string;
  partyValue: string;
  salesExecutive: string;
  backupExecutive: string;
  terms: string;
  qtnItems: QuotationItemRow[];
  enableSplit: boolean;
}

function QuotationDetailContent({ quotation }: { quotation: Quotation }) {
  const {
    customers,
    leads,
    items,
    salesOrders,
    saveQuotation,
    saveSalesOrder,
    recordLifecycleActivity,
  } = useCrmStore();
  const isSubmitted = quotation.status === "Submitted";
  const convertedSalesOrder = salesOrders.find(
    (order) => order.quotationId === quotation.id && order.status !== "Cancelled"
  );

  const matchedCustomer = customers.find((c) => c.name === quotation.partyName);
  const matchedLead = leads.find((l) => l.name === quotation.partyName);

  const [activeTab, setActiveTab] = React.useState("details");
  useOpenFollowUp(React.useCallback(() => setActiveTab("timeline"), []));
  const [submissionBlock, setSubmissionBlock] =
    React.useState<QuotationSubmissionBlockReason | null>(null);
  const [priceListOpen, setPriceListOpen] = React.useState(false);

  React.useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "ledgers") setActiveTab(tab);
  }, []);

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    return () => window.removeEventListener("open-record-payment", onOpenPayment);
  }, []);
  const [partyValue, setPartyValue] = React.useState<string>(
    matchedCustomer
      ? `customer:${matchedCustomer.id}`
      : matchedLead
        ? `lead:${matchedLead.id}`
        : ""
  );
  React.useEffect(() => {
    const [kind, leadIdFromParty] = partyValue.split(":");
    if (kind !== "lead") return;
    const convertedLead = leads.find((lead) => lead.id === leadIdFromParty);
    if (
      convertedLead?.status === "Converted" &&
      convertedLead.customerId &&
      customers.some((customer) => customer.id === convertedLead.customerId)
    ) {
      setPartyValue(`customer:${convertedLead.customerId}`);
    }
  }, [partyValue, leads, customers]);
  const [salesExecutive, setSalesExecutive] = React.useState(
    quotation.salesExecutive
  );
  const [terms, setTerms] = React.useState(
    quotation.termsAndConditions ?? ""
  );
  const [backupExecutive, setBackupExecutive] = React.useState(
    matchedCustomer?.backupExecutive ?? matchedLead?.backupExecutive ?? ""
  );
  const [qtnItems, setQtnItems] = React.useState<QuotationItemRow[]>(() =>
    quotation.items?.length
      ? quotation.items.map((line) => ({
          id: line.id,
          item: line.itemId,
          qty: String(line.qty),
          accessoryItemIds: line.accessoryItemIds,
          accessoryQuantities: Object.fromEntries(
            Object.entries(line.accessoryQuantities ?? {}).map(([id, qty]) => [id, String(qty)])
          ),
          price: String(line.rate),
          remarks: line.remarks ?? "",
          splitName: line.splitName ?? "",
          splitQty: line.splitQty ?? "",
        }))
      : [
          {
            id: "qtn-1",
            item: "",
            qty: "1",
            price: "",
            remarks: "",
            splitName: "",
            splitQty: "",
          },
        ]
  );
  const [enableSplit, setEnableSplit] = React.useState(
    quotation.enableSplit ??
      Boolean(quotation.items?.some((line) => line.splitName || line.splitQty))
  );
  const selectedLead = React.useMemo(() => {
    const [kind, id] = partyValue.split(":");
    return kind === "lead" ? leads.find((lead) => lead.id === id) : undefined;
  }, [partyValue, leads]);
  const quotationMockItems = React.useMemo(
    () =>
      Array.from(
        new Set(qtnItems.flatMap((row) => [row.item, ...(row.accessoryItemIds ?? [])]).filter(isMockQuotationItemId))
      )
        .flatMap((id) => {
          const item = items.find((candidate) => candidate.id === id);
          return item && item.status !== "Converted" ? [item] : [];
        }),
    [qtnItems, items]
  );
  const handleQuotationItemsChange = React.useCallback<
    React.Dispatch<React.SetStateAction<QuotationItemRow[]>>
  >(
    (update) => {
      const nextRows =
        typeof update === "function" ? update(qtnItems) : update;
      setQtnItems(nextRows);
      setSubmissionBlock((current) =>
        current
          ? getQuotationSubmissionBlockReason(
              partyValue.split(":")[0],
              nextRows.flatMap((row) => [row.item, ...(row.accessoryItemIds ?? [])])
            )
          : null
      );
    },
    [qtnItems, partyValue]
  );
  const restoreQuotationDraft = React.useCallback((draft: QuotationDraft) => {
    setActiveTab(draft.activeTab);
    setPartyValue(draft.partyValue);
    setSalesExecutive(draft.salesExecutive);
    setBackupExecutive(draft.backupExecutive);
    setTerms(draft.terms);
    setQtnItems(draft.qtnItems);
    setEnableSplit(draft.enableSplit);
    setSubmissionBlock(null);
  }, []);
  React.useEffect(() => {
    const resolvedRows = qtnItems.map((row) => {
      const item = resolveConvertedQuotationItemId(row.item, items);
      const ids = row.accessoryItemIds ?? [];
      const resolved = ids.map((id) => resolveConvertedQuotationItemId(id, items));
      if (item === row.item && resolved.every((id, index) => id === ids[index])) return row;
      return {
        ...row,
        item,
        accessoryItemIds: [...new Set(resolved)],
        accessoryQuantities: Object.fromEntries(resolved.map((id, index) => [
          id, row.accessoryQuantities?.[ids[index]] ?? "1",
        ])),
      };
    });
    if (resolvedRows.some((row, index) => row !== qtnItems[index])) {
      setQtnItems(resolvedRows);
    }
  }, [items, qtnItems]);

  const showLeadError = submissionBlock === "lead" && partyValue.startsWith("lead:");

  const createMockItem = useQuotationMockItemCreation<QuotationDraft>(
    restoreQuotationDraft
  );
  const openQuotationQuickLink = useQuotationQuickLink<QuotationDraft>();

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

  const persistQuotation = React.useCallback((
    status: Quotation["status"] = quotation.status,
    showToast = true
  ) => {
    if (!partyValue.trim()) {
      toast.error("Party Name is required.");
      return;
    }
    if (!salesExecutive.trim()) {
      toast.error("Sales Executive is required.");
      return;
    }

    const [kind, id] = partyValue.split(":");
    const resolvedRows = qtnItems.map((row) => ({
      ...row,
      item: resolveConvertedQuotationItemId(row.item, items),
    }));
    if (resolvedRows.some((row, index) => row.item !== qtnItems[index]?.item)) {
      setQtnItems(resolvedRows);
    }
    if (status === "Submitted") {
      const blockReason = getQuotationSubmissionBlockReason(
        kind,
        resolvedRows.flatMap((row) => [row.item, ...(row.accessoryItemIds ?? [])])
      );
      if (blockReason) {
        setSubmissionBlock(blockReason);
        setActiveTab(blockReason === "lead" ? "details" : "quotation");
        toast.error(getQuotationSubmissionBlockMessage(blockReason));
        return;
      }
    }
    setSubmissionBlock(null);
    const partyName =
      kind === "customer"
        ? (customers.find((c) => c.id === id)?.name ?? "")
        : kind === "lead"
          ? (leads.find((l) => l.id === id)?.name ?? "")
          : quotation.partyName;

    for (const row of resolvedRows) {
      if (items.find((item) => item.id === row.item)?.maintainStock !== false) continue;
      for (const id of row.accessoryItemIds ?? []) {
        const accessory = items.find((item) => item.id === id);
        const qty = Number(row.accessoryQuantities?.[id] ?? "1");
        if (validateUomQuantity(qty, accessory?.uom ?? "PCS")) {
          toast.error(`Enter a valid quantity for ${accessory?.itemName ?? id}.`);
          return;
        }
      }
    }

    const mappedItems = resolvedRows
      .filter((row) => row.item.trim())
      .map((row) => {
        const nonStock = items.find((item) => item.id === row.item)?.maintainStock === false;
        return {
          id: row.id,
          itemId: row.item,
          qty: nonStock ? 1 : Number(row.qty) || 0,
          accessoryItemIds: nonStock ? row.accessoryItemIds : undefined,
          accessoryQuantities: nonStock && row.accessoryItemIds?.length
            ? Object.fromEntries(row.accessoryItemIds.map((id) => [id, Number(row.accessoryQuantities?.[id] ?? "1")]))
            : undefined,
          rate: Number(row.price) || 0,
          remarks: row.remarks.trim() || undefined,
          splitName: nonStock ? undefined : row.splitName.trim() || undefined,
          splitQty: nonStock ? undefined : row.splitQty.trim() || undefined,
        };
      });

    const savedQuotation = saveQuotation(
      {
        enquiryId: quotation.enquiryId,
        partyName,
        salesExecutive,
        date: quotation.date,
        status,
        enableSplit,
        remarks: quotation.remarks,
        termsAndConditions: terms.trim() || undefined,
        items: mappedItems,
      },
      quotation.id
    );
    if (status === "Submitted") {
      recordLifecycleActivity(savedQuotation.id, "Quotation");
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    if (showToast) {
      toast.success(status === "Submitted" ? "Quotation submitted." : "Quotation saved.");
    }
    return savedQuotation;
  }, [
    partyValue,
    salesExecutive,
    customers,
    leads,
    items,
    qtnItems,
    enableSplit,
    terms,
    quotation,
    saveQuotation,
    recordLifecycleActivity,
  ]);

  React.useEffect(() => {
    function onSave() {
      persistQuotation();
    }
    function onSubmit() {
      if (quotation.status !== "Submitted") {
        const submittedQuotation = persistQuotation("Submitted", false);
        if (!submittedQuotation) return;

        const existingOrder = salesOrders.find(
          (order) =>
            order.quotationId === submittedQuotation.id &&
            order.status !== "Cancelled"
        );
        if (!existingOrder) {
          const order = saveSalesOrder({
            quotationId: submittedQuotation.id,
            enquiryId: submittedQuotation.enquiryId,
            partyName: submittedQuotation.partyName,
            salesExecutive: submittedQuotation.salesExecutive,
            date: submittedQuotation.date,
            status: "Confirmed",
            remarks: submittedQuotation.remarks,
            items: getQuotationSalesOrderItems(submittedQuotation).map((line) => ({
              id: line.id,
              itemId: line.itemId,
              qty: line.qty,
              accessoryQuantities: quotationAccessoryQuantities(line),
              rate: line.rate,
              remarks: line.remarks,
            })),
          });
          recordLifecycleActivity(order.id, "Sales Order", "confirmed");
          toast.success(
            `Quotation ${submittedQuotation.id} submitted; Sales Order ${order.id} confirmed.`
          );
        } else {
          toast.success(
            `Quotation ${submittedQuotation.id} submitted; Sales Order ${existingOrder.id} is already confirmed.`
          );
        }
      }
    }
    window.addEventListener("save-quotation", onSave);
    window.addEventListener("submit-quotation", onSubmit);
    return () => {
      window.removeEventListener("save-quotation", onSave);
      window.removeEventListener("submit-quotation", onSubmit);
    };
  }, [
    persistQuotation,
    quotation.status,
    salesOrders,
    saveSalesOrder,
    recordLifecycleActivity,
  ]);

  const executiveOptions = [
    { value: "Vikram Desai", label: "Vikram Desai" },
    { value: "Neha Kulkarni", label: "Neha Kulkarni" },
    { value: "Siddharth Rao", label: "Siddharth Rao" },
    { value: "Ananya Sharma", label: "Ananya Sharma" },
  ];

  return (
    <>
      <div className="w-full space-y-5 lg:pr-56">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList variant="line">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="quotation">Quotation</TabsTrigger>
            <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
            <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4">
            <fieldset
              disabled={isSubmitted}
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
                    setSubmissionBlock((current) =>
                      current
                        ? getQuotationSubmissionBlockReason(
                            value.split(":")[0],
                            qtnItems.map((row) => row.item)
                          )
                        : null
                    );
                  }}
                  aria-invalid={showLeadError}
                  className={showLeadError ? "!border-destructive !ring-2 !ring-destructive/40" : undefined}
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
                  onValueChange={setSalesExecutive}
                  placeholder="Select executive"
                />
              </div>

              <div className="space-y-2">
                <Label>Backup Executive</Label>
                <SearchableSelect
                  options={executiveOptions}
                  value={backupExecutive}
                  onValueChange={setBackupExecutive}
                  placeholder="Select backup executive"
                />
              </div>
            </fieldset>
          </TabsContent>

          <TabsContent value="quotation" className="mt-4">
            <fieldset
              disabled={isSubmitted}
              className="min-w-0 [&_button:disabled]:!opacity-100 [&_input:disabled]:!bg-background/35 [&_input:disabled]:!text-foreground [&_input:disabled]:!opacity-100"
            >
              <QuotationItemsEditor
                rows={qtnItems}
                onChangeRows={handleQuotationItemsChange}
                terms={terms}
                onTermsChange={setTerms}
                onCreateMockItem={(rowId, accessory) =>
                  createMockItem(rowId, {
                    activeTab: "quotation",
                    partyValue,
                    salesExecutive,
                    backupExecutive,
                    terms,
                    qtnItems,
                    enableSplit,
                  }, accessory)
                }
                highlightMockAccessories={submissionBlock === "mock"}
                invalidItemIds={
                  submissionBlock === "mock"
                    ? qtnItems
                        .filter((row) => isMockQuotationItemId(resolveConvertedQuotationItemId(row.item, items)))
                        .map((row) => row.id)
                    : []
                }
                enableSplit={enableSplit}
                onEnableSplitChange={setEnableSplit}
              />
            </fieldset>
          </TabsContent>

          <TabsContent value="timeline" className="mt-4">
            <ActivityTimeline
              stage="Quotation"
              recordId={quotation.id}
              recordHref={`/dashboard/selling/quotation/${quotation.id}`}
            />
          </TabsContent>

          <TabsContent value="ledgers" className="mt-4">
            <LedgersTab
              quotationId={quotation.id}
              enquiryId={quotation.enquiryId}
              partyName={quotation.partyName}
              stage="Quotation"
            />
          </TabsContent>
        </Tabs>
      </div>

      <aside className="fixed right-6 top-20 z-20 hidden w-48 border-l border-border/60 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav className="flex flex-col gap-1">
          {selectedLead && selectedLead.status !== "Converted" && (
            <Link
              href={`/dashboard/crm/lead/${selectedLead.id}`}
              onClick={(event) => {
                event.preventDefault();
                openQuotationQuickLink(
                  { type: "lead", id: selectedLead.id },
                  {
                    activeTab: "quotation",
                    partyValue,
                    salesExecutive,
                    backupExecutive,
                    terms,
                    qtnItems,
                    enableSplit,
                  }
                );
              }}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>{selectedLead.id}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          )}
          {quotationMockItems.map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/stock/mock-items/${item.id}`}
              onClick={(event) => {
                event.preventDefault();
                openQuotationQuickLink(
                  { type: "mock-item", id: item.id },
                  {
                    activeTab: "quotation",
                    partyValue,
                    salesExecutive,
                    backupExecutive,
                    terms,
                    qtnItems,
                    enableSplit,
                  }
                );
              }}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>{item.id}</span>
              <ArrowUpRight className="ml-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </Link>
          ))}
          {quotation.enquiryId && (
            <Link
              href={`/dashboard/crm/enquiry/${quotation.enquiryId}`}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>{quotation.enquiryId}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          )}
          {convertedSalesOrder && (
            <Link
              href={`/dashboard/selling/sales-order/${convertedSalesOrder.id}`}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>
                {convertedSalesOrder.id}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setPriceListOpen(true)}
            className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Price List</span>
            <PanelRightOpen className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
        </nav>
      </aside>

      <PriceListDrawer
        open={priceListOpen}
        onOpenChange={setPriceListOpen}
        mode="reference"
      />
    </>
  );
}

export default function QuotationDetailPage() {
  const params = useParams<{ id: string }>();
  const { quotations, hydrated } = useCrmStore();
  const quotation = quotations.find((q) => q.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={quotation}>
      {(record) => <QuotationDetailContent quotation={record} />}
    </StoreRecordGate>
  );
}
