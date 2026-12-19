"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowUpRight, ChevronUp, Paperclip, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ActivityTimeline, useOpenFollowUp } from "@/components/sales/activity-timeline";
import {
  ExtractedDraft,
  type ExtractedDraftRow,
} from "@/components/crm/extracted-draft";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import {
  useEnquiryCreation,
  useEnquiryQuickLink,
} from "@/components/crm/enquiry-creation-navigation";
import { ItemCombobox } from "@/components/stock/item-combobox";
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
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";
import { parseEnquiryItems, type Enquiry, type EnquiryItemInput } from "@/lib/enquiries-data";
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";

const executives = [
  "Vikram Desai",
  "Neha Kulkarni",
  "Siddharth Rao",
  "Ananya Sharma",
] as const;

function EnquiryDetailContent({ enquiry }: { enquiry: Enquiry }) {
  const {
    quotations,
    customers,
    leads,
    items,
    mockItems,
    saveEnquiry,
    recordLifecycleActivity,
  } = useCrmStore();

  const linkedQuotation = quotations.find((q) => q.enquiryId === enquiry.id);

  const matchedCustomer = customers.find((c) => c.name === enquiry.partyName);
  const matchedLead = leads.find((l) => l.name === enquiry.partyName);

  const formRef = React.useRef<HTMLFormElement>(null);
  const [partyValue, setPartyValue] = React.useState<string>(
    matchedCustomer
      ? `customer:${matchedCustomer.id}`
      : matchedLead
        ? `lead:${matchedLead.id}`
        : ""
  );
  const [mobileNumber, setMobileNumber] = React.useState<string>(
    matchedCustomer?.mobile ?? matchedLead?.mobile ?? ""
  );
  const [partyType, setPartyType] = React.useState<string>(
    matchedCustomer?.entityType ?? matchedLead?.type ?? ""
  );
  const [salesExecutive, setSalesExecutive] = React.useState<string>(
    enquiry.salesExecutive
  );
  const [backupExecutive, setBackupExecutive] = React.useState<string>(
    matchedCustomer?.backupExecutive ?? matchedLead?.backupExecutive ?? ""
  );
  const [activeTab, setActiveTab] = React.useState("details");
  useOpenFollowUp(React.useCallback(() => setActiveTab("activity"), []));

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    return () => window.removeEventListener("open-record-payment", onOpenPayment);
  }, []);
  const [requirements, setRequirements] = React.useState(enquiry.requirements ?? "");
  const [reqItems, setReqItems] = React.useState<EnquiryItemInput[]>(() =>
    enquiry.items?.length
      ? enquiry.items.map((line) => ({
          id: line.id,
          item: line.itemId,
          qty: String(line.qty),
          notes: line.remarks ?? "",
        }))
      : [{ id: "req-1", item: "", qty: "", notes: "" }]
  );
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [extractedRows, setExtractedRows] = React.useState<ExtractedDraftRow[]>(
    []
  );
  const [showDraft, setShowDraft] = React.useState(false);
  const [inputsCollapsed, setInputsCollapsed] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);

  const isReadOnly = enquiry.status !== "Draft";

  const [restoredDraft, setRestoredDraft] = React.useState(false);
  const startCreation = useEnquiryCreation((draft) => {
    setPartyValue(draft.partyValue);
    setMobileNumber(draft.mobileNumber);
    setPartyType(draft.partyType);
    setSalesExecutive(draft.salesExecutive);
    setBackupExecutive(draft.backupExecutive);
    setRequirements(draft.requirements);
    setReqItems(draft.reqItems);
    setAttachments(draft.attachments);
    setExtractedRows(draft.extractedRows);
    setShowDraft(draft.showDraft);
    setActiveTab(draft.activeTab);
    setInputsCollapsed(draft.inputsCollapsed ?? false);
    setRestoredDraft(true);
  });
  const draft = {
    partyValue, mobileNumber, partyType, salesExecutive, backupExecutive,
    requirements, reqItems, attachments, extractedRows, showDraft, activeTab,
    inputsCollapsed,
  };
  const openConversionQuickLink = useEnquiryQuickLink<typeof draft>();

  const markDirty = React.useCallback(() => {
    if (isReadOnly) return;
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, [isReadOnly]);

  React.useEffect(() => {
    if (!restoredDraft) return;
    markDirty();
    setRestoredDraft(false);
  }, [markDirty, restoredDraft]);

  const persistEnquiry = React.useCallback((status: Enquiry["status"]) => {
    const partyName = partyValue.startsWith("customer:")
      ? customers.find((customer) => `customer:${customer.id}` === partyValue)?.name
      : leads.find((lead) => `lead:${lead.id}` === partyValue)?.name;
    if (!partyName || !salesExecutive) {
      setError(!partyName ? "Party Name is required." : "Sales Executive is required.");
      return false;
    }

    const lineItems = parseEnquiryItems(reqItems, new Set(items.filter((item) => item.maintainStock === false).map((item) => item.id)));
    if (status === "Submitted" && !reqItems.some((row) => row.item.trim())) {
      setActiveTab("requirements");
      toast.error("Add at least one item before submitting this enquiry.");
      return false;
    }
    if (status === "Submitted" && reqItems.some((row) => !row.item.trim() && row.qty.trim())) {
      setActiveTab("requirements");
      toast.error("Select an item for each quantity entered.");
      return false;
    }
    if (!lineItems) {
      setActiveTab("requirements");
      toast.error("Enter a positive quantity for each enquiry item.");
      return false;
    }

    saveEnquiry({
      partyName,
      type: partyType === "Company" ? "Company" : "Individual",
      salesExecutive,
      date: enquiry.date,
      status,
      items: lineItems,
      requirements,
    }, enquiry.id);
    if (status === "Submitted") {
      recordLifecycleActivity(enquiry.id, "Enquiry");
    }
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    return true;
  }, [customers, enquiry.date, enquiry.id, items, leads, partyType, partyValue,
    reqItems, requirements, salesExecutive, saveEnquiry, recordLifecycleActivity]);

  React.useEffect(() => {
    const handleSave = () => formRef.current?.requestSubmit();
    const handleSubmitEnquiry = () => {
      if (!isReadOnly && persistEnquiry("Submitted")) {
        toast.success("Enquiry submitted");
      }
    };
    window.addEventListener("save-new-enquiry", handleSave);
    window.addEventListener("submit-enquiry", handleSubmitEnquiry);
    return () => {
      window.removeEventListener("save-new-enquiry", handleSave);
      window.removeEventListener("submit-enquiry", handleSubmitEnquiry);
    };
  }, [isReadOnly, persistEnquiry]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (isReadOnly || !persistEnquiry("Draft")) return;

    toast.success("Enquiry updated");
  }

  const [linkedPartyType, linkedPartyId] = partyValue.split(":");
  const linkedItemIds = [...new Set(reqItems.map((row) => row.item).filter(Boolean))];

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onChange={markDirty}
        noValidate
        className="w-full space-y-5 lg:pr-56"
      >
        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList variant="line">
            <TabsTrigger
              value="details"
              className="text-white/60 hover:text-white aria-[selected=true]:text-white"
            >
              Details
            </TabsTrigger>
            <TabsTrigger
              value="requirements"
              className="text-white/60 hover:text-white aria-[selected=true]:text-white"
            >
              Requirements
            </TabsTrigger>
            <TabsTrigger
              value="activity"
              className="text-white/60 hover:text-white aria-[selected=true]:text-white"
            >
              Activity Timeline
            </TabsTrigger>
            <TabsTrigger
              value="ledgers"
              className="text-white/60 hover:text-white aria-[selected=true]:text-white"
            >
              Ledgers
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="details"
            className="mt-4 max-w-2xl space-y-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md"
          >
            <fieldset
              disabled={isReadOnly}
              className="space-y-5 [&_button:disabled]:opacity-100 [&_input:disabled]:opacity-100 [&_select:disabled]:opacity-100 [&_textarea:disabled]:opacity-100"
            >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="party-name">
                  Party Name <span className="text-[#e24c4c]">*</span>
                </Label>
                <SearchableSelect
                  id="party-name"
                  value={partyValue}
                  onValueChange={(val) => {
                    setPartyValue(val);
                    if (val.startsWith("customer:")) {
                      const id = val.replace("customer:", "");
                      const cust = customers.find((c) => c.id === id);
                      setMobileNumber(cust?.mobile ?? "");
                      setPartyType(cust?.entityType ?? "");
                      if (cust?.executive) setSalesExecutive(cust.executive);
                      if (cust?.backupExecutive)
                        setBackupExecutive(cust.backupExecutive);
                    } else if (val.startsWith("lead:")) {
                      const id = val.replace("lead:", "");
                      const lead = leads.find((l) => l.id === id);
                      setMobileNumber(lead?.mobile ?? "");
                      setPartyType(lead?.type ?? "");
                      if (lead?.tagExecutive)
                        setSalesExecutive(lead.tagExecutive);
                      if (lead?.backupExecutive)
                        setBackupExecutive(lead.backupExecutive);
                    }
                    markDirty();
                  }}
                  placeholder="Select customer or lead"
                  searchPlaceholder="Search customers or leads..."
                  groups={[
                    {
                      label: "Customers",
                      options: customers.map((c) => ({
                        value: `customer:${c.id}`,
                        label: c.name,
                      })),
                    },
                    {
                      label: "Leads",
                      options: leads
                        .filter((l) => l.status === "Open")
                        .map((l) => ({
                          value: `lead:${l.id}`,
                          label: l.name,
                        })),
                    },
                  ]}
                  footerAction={{
                    label: (
                      <span className="flex items-center gap-1.5">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        New Lead
                      </span>
                    ),
                    onSelect: () => startCreation({ type: "lead" }, draft),
                  }}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="party-mobile">
                  Mobile Number <span className="text-[#e24c4c]">*</span>
                </Label>
                <Input
                  id="party-mobile"
                  type="tel"
                  readOnly
                  placeholder="Auto-populated from Party"
                  value={mobileNumber}
                  className="border-border/60 !bg-background/35"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="party-type">
                  Type <span className="text-[#e24c4c]">*</span>
                </Label>
                <Input
                  id="party-type"
                  type="text"
                  readOnly
                  placeholder="Auto-populated from Party"
                  value={partyType}
                  className="border-border/60 !bg-background/35"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sales-executive">
                  Sales Executive <span className="text-[#e24c4c]">*</span>
                </Label>
                <SearchableSelect
                  id="sales-executive"
                  value={salesExecutive}
                  onValueChange={(val) => {
                    setSalesExecutive(val);
                    markDirty();
                  }}
                  placeholder="Select executive"
                  searchPlaceholder="Search executive..."
                  options={executives.map((exec) => ({
                    value: exec,
                    label: exec,
                  }))}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="backup-executive">Backup Executive</Label>
                <SearchableSelect
                  id="backup-executive"
                  value={backupExecutive}
                  onValueChange={(val) => {
                    setBackupExecutive(val);
                    markDirty();
                  }}
                  placeholder="Select backup executive"
                  searchPlaceholder="Search executive..."
                  options={executives.map((exec) => ({
                    value: exec,
                    label: exec,
                  }))}
                />
              </div>
            </div>
            </fieldset>
          </TabsContent>

          <TabsContent
            value="requirements"
            className="mt-4 w-full min-w-0 space-y-5"
          >
            <fieldset
              disabled={isReadOnly}
              className={`rounded-lg border border-border/60 bg-background/35 backdrop-blur-md [&_button:disabled]:opacity-100 [&_input:disabled]:opacity-100 [&_select:disabled]:opacity-100 [&_textarea:disabled]:opacity-100 ${
                inputsCollapsed ? "px-4 py-2" : "space-y-5 p-6"
              }`}
            >
            {inputsCollapsed ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Source Inputs: {reqItems.filter((r) => r.item.trim()).length} item(s), {attachments.length} file(s)
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setInputsCollapsed(false)}
                  className="h-7 border border-foreground/20 text-xs dark:border-white/15"
                >
                  Edit Inputs
                </Button>
              </div>
            ) : (
            <>
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
              <div className="space-y-3">
                <Label>Items</Label>
                <div className="rounded-md border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="w-24">Qty</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reqItems.map((row, idx) => (
                      <TableRow key={row.id}>
                        <TableCell>
                          <ItemCombobox
                            value={row.item}
                            className={isReadOnly ? "has-disabled:opacity-100" : undefined}
                            excludeIds={reqItems
                              .filter((selectedRow) => selectedRow.id !== row.id)
                              .map((selectedRow) => selectedRow.item)}
                            includeMockItems
                            onCreateMockItem={() => startCreation({ type: "mock-item", rowId: row.id }, draft)}
                            onValueChange={(val) => {
                              setReqItems((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, item: val } : r
                                )
                              );
                              markDirty();
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          {items.some((item) => item.id === row.item && item.maintainStock === false) ? (
                            <span className="text-sm text-muted-foreground">—</span>
                          ) : (
                            <Input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReqItems((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, qty: val } : r
                                  )
                                );
                              }}
                              className="border-border/60 !bg-background/35"
                            />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            {idx === reqItems.length - 1 && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="icon"
                                aria-label="Add item"
                                onClick={() => {
                                  setReqItems((prev) => [
                                    ...prev,
                                    {
                                      id: `req-${Date.now()}`,
                                      item: "",
                                      qty: "",
                                      notes: "",
                                    },
                                  ]);
                                  markDirty();
                                }}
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
                            disabled={reqItems.length === 1}
                            onClick={() => {
                              setReqItems((prev) =>
                                prev.filter((r) => r.id !== row.id)
                              );
                              markDirty();
                            }}
                            className="text-muted-foreground hover:text-destructive"
                          >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              </div>

              <div className="space-y-3">
                <Label>Attachments</Label>
                <div className="space-y-3 rounded-md border border-border/60 bg-background/35 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Only attach the page / image of the document where items are specified.
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      aria-label="Attach File"
                      onClick={() => fileInputRef.current?.click()}
                      className={ADD_ROW_ICON_BUTTON_CLASS}
                    >
                      <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    if (files.length > 0) {
                      setAttachments((prev) => [...prev, ...files]);
                      markDirty();
                    }
                    e.target.value = "";
                  }}
                />
              </div>

              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/40 px-2.5 py-1 text-xs text-foreground/90"
                    >
                      <span className="max-w-44 truncate">{file.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => {
                          setAttachments((prev) =>
                            prev.filter((_, i) => i !== idx)
                          );
                          markDirty();
                        }}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
                </div>
                <div className="flex justify-end gap-2">
                  {showDraft && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      aria-label="Collapse inputs"
                      onClick={() => setInputsCollapsed(true)}
                      className="h-8 w-8 border border-foreground/20 dark:border-white/15"
                    >
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const next: ExtractedDraftRow[] = [];
                      reqItems.forEach((r, idx) => {
                        const raw = r.item.trim();
                        if (!raw) return;
                        const exact = items.find(
                          (it) =>
                            it.id === raw ||
                            it.itemName.toLowerCase() === raw.toLowerCase() ||
                            it.itemCode.toLowerCase() === raw.toLowerCase()
                        );
                        next.push({
                          id: `ext-item-${idx}-${Date.now()}`,
                          inputItem: exact ? exact.itemName : raw,
                          source: "Items List",
                          matchedItem: exact ? exact.id : "",
                          confidence: exact ? 100 : 60,
                          qty: r.qty ?? "",
                        });
                      });
                      setExtractedRows(next);
                      setShowDraft(true);
                      setInputsCollapsed(true);
                    }}
                  >
                    Extract Draft
                  </Button>
                </div>
              </div>
            </div>

            </>
            )}

            </fieldset>

            {showDraft && (
              <div className="min-w-0">
                <ExtractedDraft
                  files={attachments}
                  rows={extractedRows}
                  onChangeRows={setExtractedRows}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="enquiry-requirements">Notes</Label>
              <Textarea
                id="enquiry-requirements"
                placeholder="Additional project notes or lighting requirements..."
                rows={3}
                value={requirements}
                readOnly={isReadOnly}
                onChange={(event) => setRequirements(event.target.value)}
                className="border-border/60 !bg-background/35 read-only:cursor-default"
              />
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-4">
            <ActivityTimeline
              canLog={Boolean(partyValue && salesExecutive)}
              stage="Enquiry"
              recordId={enquiry!.id}
              recordHref={`/dashboard/crm/enquiry/${enquiry!.id}`}
            />
          </TabsContent>

          <TabsContent value="ledgers" className="mt-4">
            <LedgersTab
              enquiryId={enquiry!.id}
              partyName={enquiry!.partyName}
              stage="Enquiry"
            />
          </TabsContent>
        </Tabs>
      </form>



      <aside className="fixed right-6 top-20 z-20 hidden max-h-[calc(100dvh-7rem)] w-48 overflow-y-auto border-l border-border/60 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav className="flex flex-col gap-1">
          {linkedPartyId && (linkedPartyType === "lead" || linkedPartyType === "customer") && (
            (() => {
              const lead = linkedPartyType === "lead"
                ? leads.find((record) => record.id === linkedPartyId)
                : undefined;
              const convertedCustomerId = lead?.status === "Converted" ? lead.customerId : undefined;
              const href = convertedCustomerId
                ? `/dashboard/selling/customer/${encodeURIComponent(convertedCustomerId)}`
                : `${linkedPartyType === "lead" ? "/dashboard/crm/lead" : "/dashboard/selling/customer"}/${encodeURIComponent(linkedPartyId)}`;
              return (
                <Link
                  href={href}
                  onClick={(event) => {
                    if (lead && lead.status !== "Converted") {
                      event.preventDefault();
                      openConversionQuickLink({ type: "lead", id: lead.id }, draft);
                    }
                  }}
                  className="block rounded-md px-2.5 py-1.5 text-sm hover:bg-foreground/10"
                >
                  {linkedPartyId}
                </Link>
              );
            })()
          )}
          {linkedItemIds.map((id) => {
            const mockItem = mockItems.find((item) => item.id === id);
            const convertedItemId = mockItem?.status === "Converted" ? mockItem.convertedToItemId : undefined;
            const mock = Boolean(mockItem && !convertedItemId);
            const targetId = convertedItemId ?? id;
            if (!mock && !items.some((item) => item.id === targetId)) return null;
            return (
              <Link
                key={id}
                href={`/dashboard/stock/${mock ? "mock-items" : "item"}/${encodeURIComponent(targetId)}`}
                onClick={(event) => {
                  if (mock) {
                    event.preventDefault();
                    openConversionQuickLink({ type: "mock-item", id }, draft);
                  }
                }}
                className="block rounded-md px-2.5 py-1.5 text-sm hover:bg-foreground/10"
              >
                {id}
              </Link>
            );
          })}
          {linkedQuotation && (
            <Link
              href={`/dashboard/selling/quotation/${linkedQuotation.id}`}
              className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span>{linkedQuotation.id}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          )}
        </nav>
      </aside>
    </>
  );
}

export default function EnquiryDetailPage() {
  const params = useParams<{ id: string }>();
  const { enquiries, hydrated } = useCrmStore();
  const enquiry = enquiries.find((item) => item.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={enquiry}>
      {(record) => <EnquiryDetailContent key={record.id} enquiry={record} />}
    </StoreRecordGate>
  );
}
