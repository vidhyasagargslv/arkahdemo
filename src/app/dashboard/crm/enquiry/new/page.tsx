"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import Link from "next/link";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronUp, Paperclip, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { ActivityTimeline } from "@/components/sales/activity-timeline";
import {
  ExtractedDraft,
  type ExtractedDraftRow,
} from "@/components/crm/extracted-draft";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import { useEnquiryCreation } from "@/components/crm/enquiry-creation-navigation";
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
import { ADD_ROW_ICON_BUTTON_CLASS } from "@/lib/status-styles";
import { parseEnquiryItems, type EnquiryItemInput } from "@/lib/enquiries-data";
import { useCrmStore } from "@/lib/crm-store";

const executives = [
  "Vikram Desai",
  "Neha Kulkarni",
  "Siddharth Rao",
  "Ananya Sharma",
] as const;

function NewEnquiryForm() {
  const router = useRouter();
  const {
    items,
    mockItems,
    leads,
    customers,
    saveEnquiry,
    recordLifecycleActivity,
  } = useCrmStore();
  const searchParams = useSearchParams();
  const leadId = searchParams.get("leadId");
  const sourceLead = leadId
    ? leads.find((item) => item.id === leadId)
    : undefined;

  const formRef = React.useRef<HTMLFormElement>(null);
  const submitStatusRef = React.useRef<"Draft" | "Submitted">("Draft");
  const [partyValue, setPartyValue] = React.useState<string>(
    sourceLead ? `lead:${sourceLead.id}` : ""
  );
  const [mobileNumber, setMobileNumber] = React.useState<string>(
    sourceLead?.mobile ?? ""
  );
  const [partyType, setPartyType] = React.useState<string>(
    sourceLead?.type ?? ""
  );
  const [salesExecutive, setSalesExecutive] = React.useState<string>(
    sourceLead?.tagExecutive ?? ""
  );
  const [backupExecutive, setBackupExecutive] = React.useState<string>(
    sourceLead?.backupExecutive ?? ""
  );
  const leadPrefillApplied = React.useRef(Boolean(sourceLead));

  // Apply ?leadId= after store hydration (user-created leads are not in seed).
  React.useEffect(() => {
    if (!leadId || leadPrefillApplied.current || partyValue) return;
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) return;
    leadPrefillApplied.current = true;
    setPartyValue(`lead:${lead.id}`);
    setMobileNumber(lead.mobile);
    setPartyType(lead.type);
    if (lead.tagExecutive) setSalesExecutive(lead.tagExecutive);
    if (lead.backupExecutive) setBackupExecutive(lead.backupExecutive);
  }, [leadId, leads, partyValue]);
  const [requirements, setRequirements] = React.useState("");
  const [reqItems, setReqItems] = React.useState<EnquiryItemInput[]>([{ id: "req-1", item: "", qty: "", notes: "" }]);
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [extractedRows, setExtractedRows] = React.useState<ExtractedDraftRow[]>(
    []
  );
  const [showDraft, setShowDraft] = React.useState(false);
  const [inputsCollapsed, setInputsCollapsed] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = React.useState("details");

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    return () => window.removeEventListener("open-record-payment", onOpenPayment);
  }, []);
  const [error, setError] = React.useState<string | null>(null);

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
    setInputsCollapsed(draft.inputsCollapsed ?? false);
    setActiveTab(draft.activeTab);
    setRestoredDraft(true);
  });
  const draft = {
    partyValue, mobileNumber, partyType, salesExecutive, backupExecutive,
    requirements, reqItems, attachments, extractedRows, showDraft, activeTab,
    inputsCollapsed,
  };

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  React.useEffect(() => {
    if (!restoredDraft) return;
    markDirty();
    setRestoredDraft(false);
  }, [markDirty, restoredDraft]);

  React.useEffect(() => {
    const handleSave = () => {
      submitStatusRef.current = "Draft";
      formRef.current?.requestSubmit();
    };
    const handleSubmitEnquiry = () => {
      submitStatusRef.current = "Submitted";
      formRef.current?.requestSubmit();
    };
    window.addEventListener("save-new-enquiry", handleSave);
    window.addEventListener("submit-enquiry", handleSubmitEnquiry);
    return () => {
      window.removeEventListener("save-new-enquiry", handleSave);
      window.removeEventListener("submit-enquiry", handleSubmitEnquiry);
    };
  }, []);

  const selectedPartyLabel = React.useMemo(() => {
    if (!partyValue) return null;
    if (partyValue.startsWith("customer:")) {
      const id = partyValue.replace("customer:", "");
      return customers.find((c) => c.id === id)?.name ?? null;
    }
    if (partyValue.startsWith("lead:")) {
      const id = partyValue.replace("lead:", "");
      return leads.find((l) => l.id === id)?.name ?? null;
    }
    return null;
  }, [partyValue, customers, leads]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const status = submitStatusRef.current;
    submitStatusRef.current = "Draft";

    if (!partyValue) {
      setError("Party Name is required.");
      return;
    }

    if (!salesExecutive) {
      setError("Sales Executive is required.");
      return;
    }

    const partyName =
      (partyValue.startsWith("customer:")
        ? customers.find((c) => c.id === partyValue.replace("customer:", ""))
            ?.name
        : leads.find((l) => l.id === partyValue.replace("lead:", ""))?.name) ??
      "";

    const lineItems = parseEnquiryItems(reqItems, new Set(items.filter((item) => item.maintainStock === false).map((item) => item.id)));
    if (status === "Submitted" && !reqItems.some((row) => row.item.trim())) {
      setActiveTab("requirements");
      toast.error("Add at least one item before submitting this enquiry.");
      return;
    }
    if (status === "Submitted" && reqItems.some((row) => !row.item.trim() && row.qty.trim())) {
      setActiveTab("requirements");
      toast.error("Select an item for each quantity entered.");
      return;
    }
    if (!lineItems) {
      setActiveTab("requirements");
      toast.error("Enter a positive quantity for each enquiry item.");
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const saved = saveEnquiry({
      partyName,
      type: (partyType as "Company" | "Individual") || "Individual",
      salesExecutive,
      date: today,
      status,
      items: lineItems,
      requirements,
    });
    if (status === "Submitted") {
      recordLifecycleActivity(saved.id, "Enquiry");
    }
    toast.success(status === "Submitted" ? "Enquiry submitted" : "Enquiry saved");
    router.push(`/dashboard/crm/enquiry/${saved.id}`);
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
                    } else {
                      setMobileNumber("");
                      setPartyType("");
                    }
                    if (val.startsWith("customer:")) {
                      const id = val.replace("customer:", "");
                      const cust = customers.find((c) => c.id === id);
                      setMobileNumber(cust?.mobile ?? "");
                    } else if (val.startsWith("lead:")) {
                      const id = val.replace("lead:", "");
                      const lead = leads.find((l) => l.id === id);
                      setMobileNumber(lead?.mobile ?? "");
                    } else {
                      setMobileNumber("");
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
          </TabsContent>

          <TabsContent
            value="requirements"
            className="mt-4 w-full min-w-0 space-y-5 rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md sm:p-6"
          >
            {inputsCollapsed ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                <span className="text-xs text-muted-foreground">
                  Source Inputs: {reqItems.filter((row) => row.item.trim()).length} item(s), {attachments.length} file(s)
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
            {/* Items Table */}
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

            {/* Attachments */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-48 flex-1 space-y-0.5">
                  <Label>Attachments</Label>
                  <p className="text-xs text-muted-foreground">
                    Only attach the page / image of the document where items are
                    specified.
                  </p>
                </div>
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
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="border border-foreground/20 dark:border-white/15"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  Attach File
                </Button>
                <div className="ml-auto flex items-center gap-2">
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

              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {attachments.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/40 px-2.5 py-1 text-xs text-foreground/90"
                    >
                      <Paperclip
                        className="h-3 w-3 text-muted-foreground"
                        aria-hidden="true"
                      />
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

            </>
            )}

            {showDraft && (
              <ExtractedDraft
                files={attachments}
                rows={extractedRows}
                onChangeRows={setExtractedRows}
              />
            )}

            {/* Additional Notes */}
            <div className="space-y-2">
              <Label htmlFor="enquiry-requirements">Notes</Label>
              <Textarea
                id="enquiry-requirements"
                placeholder="Additional project notes or lighting requirements..."
                rows={3}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                className="border-border/60 !bg-background/35"
              />
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-4">
            <ActivityTimeline canLog={Boolean(partyValue && salesExecutive)} />
          </TabsContent>

          <TabsContent value="ledgers" className="mt-4">
            <LedgersTab stage="Enquiry" />
          </TabsContent>
        </Tabs>
      </form>



      {/* Quick Links (fixed to right extreme, no card) */}
      <aside className="fixed right-6 top-20 z-20 hidden max-h-[calc(100dvh-7rem)] w-48 overflow-y-auto border-l border-white/30 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav aria-label="Quick Links" className="flex flex-col gap-1">
          {linkedPartyId && (linkedPartyType === "lead" || linkedPartyType === "customer") && (
            <Link
              href={`${linkedPartyType === "lead" ? "/dashboard/crm/lead" : "/dashboard/selling/customer"}/${encodeURIComponent(linkedPartyId)}`}
              className="block rounded-md px-2.5 py-1.5 text-sm hover:bg-foreground/10"
            >
              {linkedPartyId}
            </Link>
          )}
          {linkedItemIds.map((id) => {
            const mock = mockItems.some((item) => item.id === id);
            if (!mock && !items.some((item) => item.id === id)) return null;
            return (
              <Link
                key={id}
                href={`/dashboard/stock/${mock ? "mock-items" : "item"}/${encodeURIComponent(id)}`}
                className="block rounded-md px-2.5 py-1.5 text-sm hover:bg-foreground/10"
              >
                {id}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

export default function NewEnquiryPage() {
  return (
    <StoreRouteDraftGate>
      <NewEnquiryForm />
    </StoreRouteDraftGate>
  );
}
