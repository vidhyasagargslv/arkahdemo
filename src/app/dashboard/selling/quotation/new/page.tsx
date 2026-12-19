"use client";

import { validateUomQuantity } from "@/lib/sales-lifecycle-engine";
import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, PanelRightOpen, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ActivityTimeline } from "@/components/sales/activity-timeline";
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
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore } from "@/lib/crm-store";
import {
  getQuotationSubmissionBlockMessage,
  getQuotationSubmissionBlockReason,
  getQuotationSalesOrderItems,
  quotationAccessoryQuantities,
  isMockQuotationItemId,
  resolveConvertedQuotationItemId,
  type QuotationSubmissionBlockReason,
} from "@/lib/quotations-data";

interface NewQuotationDraft {
  activeTab: string;
  partyValue: string;
  salesExecutive: string;
  backupExecutive: string;
  enquiryId: string;
  validTill: string;
  notes: string;
  terms: string;
  qtnItems: QuotationItemRow[];
  enableSplit: boolean;
}

function NewRecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const leadId = searchParams.get("leadId");
  const {
    customers,
    leads,
    items,
    enquiries,
    salesOrders,
    saveQuotation,
    saveSalesOrder,
    recordLifecycleActivity,
  } = useCrmStore();

  const [activeTab, setActiveTab] = React.useState("details");
  const [submissionBlock, setSubmissionBlock] =
    React.useState<QuotationSubmissionBlockReason | null>(null);
  const [priceListOpen, setPriceListOpen] = React.useState(false);

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    return () => window.removeEventListener("open-record-payment", onOpenPayment);
  }, []);
  const [partyValue, setPartyValue] = React.useState("");
  const [salesExecutive, setSalesExecutive] = React.useState("");
  const [backupExecutive, setBackupExecutive] = React.useState("");
  const [enquiryId, setEnquiryId] = React.useState("");
  const [validTill, setValidTill] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [terms, setTerms] = React.useState("");
  const [qtnItems, setQtnItems] = React.useState<QuotationItemRow[]>([
    {
      id: "qtn-1",
      item: "",
      qty: "1",
      price: "",
      remarks: "",
      splitName: "",
      splitQty: "",
    },
  ]);
  const [enableSplit, setEnableSplit] = React.useState(false);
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
  const leadPrefillApplied = React.useRef(false);
  const restoreQuotationDraft = React.useCallback((draft: NewQuotationDraft) => {
    setActiveTab(draft.activeTab);
    setPartyValue(draft.partyValue);
    setSalesExecutive(draft.salesExecutive);
    setBackupExecutive(draft.backupExecutive);
    setEnquiryId(draft.enquiryId);
    setValidTill(draft.validTill);
    setNotes(draft.notes);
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

  const createMockItem = useQuotationMockItemCreation<NewQuotationDraft>(
    restoreQuotationDraft
  );
  const openQuotationQuickLink = useQuotationQuickLink<NewQuotationDraft>();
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

  React.useEffect(() => {
    if (!leadId || leadPrefillApplied.current || partyValue) return;
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) return;
    leadPrefillApplied.current = true;
    setPartyValue(`lead:${lead.id}`);
    if (lead.tagExecutive) setSalesExecutive(lead.tagExecutive);
    if (lead.backupExecutive) setBackupExecutive(lead.backupExecutive);
  }, [leadId, leads, partyValue]);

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

  const selectedLead = React.useMemo(() => {
    const [kind, id] = partyValue.split(":");
    return kind === "lead" ? leads.find((lead) => lead.id === id) : undefined;
  }, [partyValue, leads]);
  const quotationMockItems = React.useMemo(
    () =>
      Array.from(new Set(qtnItems.flatMap((row) => [row.item, ...(row.accessoryItemIds ?? [])]).filter(isMockQuotationItemId)))
        .flatMap((id) => {
          const item = items.find((candidate) => candidate.id === id);
          return item && item.status !== "Converted" ? [item] : [];
        }),
    [qtnItems, items]
  );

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

  const enquiryOptions = React.useMemo(
    () =>
      enquiries.map((e) => ({
        value: e.id,
        label: `${e.id} — ${e.partyName}`,
      })),
    [enquiries]
  );

  function addItemRow() {
    setQtnItems((prev) => [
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
    ]);
  }

  function removeItemRow(id: string) {
    setQtnItems((prev) =>
      prev.length > 1 ? prev.filter((row) => row.id !== id) : prev
    );
  }

  const persistQuotation = React.useCallback((status: "Draft" | "Submitted" = "Draft") => {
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
          : "";

    if (!partyName) {
      toast.error("Party Name is required.");
      return;
    }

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

    const today = new Date().toISOString().slice(0, 10);
    const saved = saveQuotation({
      enquiryId: enquiryId || "",
      partyName,
      salesExecutive,
      date: today,
      status,
      enableSplit,
      remarks: notes.trim() || undefined,
      termsAndConditions: terms.trim() || undefined,
      items: mappedItems,
    });
    let confirmedSalesOrderId: string | undefined;
    if (status === "Submitted") {
      recordLifecycleActivity(saved.id, "Quotation");
      const existingOrder = salesOrders.find(
        (order) =>
          order.quotationId === saved.id && order.status !== "Cancelled"
      );
      if (!existingOrder) {
        const order = saveSalesOrder({
          quotationId: saved.id,
          enquiryId: saved.enquiryId || undefined,
          partyName: saved.partyName,
          salesExecutive: saved.salesExecutive,
          date: saved.date,
          status: "Confirmed",
          remarks: saved.remarks,
          items: getQuotationSalesOrderItems(saved).map((line) => ({
            id: line.id,
            itemId: line.itemId,
            qty: line.qty,
            accessoryQuantities: quotationAccessoryQuantities(line),
            rate: line.rate,
            remarks: line.remarks,
          })),
        });
        confirmedSalesOrderId = order.id;
        recordLifecycleActivity(order.id, "Sales Order", "confirmed");
      } else {
        confirmedSalesOrderId = existingOrder.id;
      }
    }
    toast.success(
      status === "Submitted"
        ? `Quotation ${saved.id} submitted; Sales Order ${confirmedSalesOrderId} confirmed.`
        : "Quotation saved."
    );
    router.push(`/dashboard/selling/quotation/${saved.id}`);
  }, [
    partyValue,
    salesExecutive,
    customers,
    leads,
    items,
    qtnItems,
    enquiryId,
    notes,
    terms,
    enableSplit,
    salesOrders,
    saveQuotation,
    saveSalesOrder,
    recordLifecycleActivity,
    router,
  ]);

  React.useEffect(() => {
    function onSave() {
      persistQuotation();
    }
    function onSubmit() {
      persistQuotation("Submitted");
    }
    window.addEventListener("save-quotation", onSave);
    window.addEventListener("submit-quotation", onSubmit);
    return () => {
      window.removeEventListener("save-quotation", onSave);
      window.removeEventListener("submit-quotation", onSubmit);
    };
  }, [persistQuotation]);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    persistQuotation();
  }

  return (
    <>
      <form onSubmit={handleSave} className="w-full space-y-5 lg:pr-56">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList variant="line">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="quotation">Quotation</TabsTrigger>
            <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
            <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4">
            <div className="grid max-w-2xl grid-cols-1 gap-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md sm:grid-cols-2">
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
            </div>
          </TabsContent>

          <TabsContent value="quotation" className="mt-4">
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
                  enquiryId,
                  validTill,
                  notes,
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
          </TabsContent>

          <TabsContent value="timeline" className="mt-4">
            <ActivityTimeline
              stage="Quotation"
              recordId={enquiryId || undefined}
            />
          </TabsContent>

          <TabsContent value="ledgers" className="mt-4">
            <LedgersTab enquiryId={enquiryId || undefined} stage="Quotation" />
          </TabsContent>
        </Tabs>
      </form>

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
                    enquiryId,
                    validTill,
                    notes,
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
                    enquiryId,
                    validTill,
                    notes,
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
          {enquiryId && (
            <Link
              href={`/dashboard/crm/enquiry/${enquiryId}`}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>{enquiryId}</span>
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

export default function NewQuotationPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
