"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { SalesOrderEditContext } from "@/components/selling/sales-order-edit-context";
import { ActivityTimeline } from "@/components/sales/activity-timeline";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import {
  SalesCartEditor,
  salesCartOrderLines,
  type SalesCartRow,
  type SalesSlip,
} from "@/components/selling/sales-cart-editor";
import Folder from "@/components/Folder";
import { FloatingSlipsFolder } from "@/components/selling/floating-slips-folder";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useCrmStore } from "@/lib/crm-store";
import { getQuotationSalesOrderItems, quotationAccessoryQuantities } from "@/lib/quotations-data";

function NewRecordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quotationId = searchParams.get("quotationId");
  const {
    facilities,
    customers,
    leads,
    quotations,
    items,
    salesOrders,
    deliveryChallans,
    samples,
    saveSalesOrder,
    recordLifecycleActivity,
  } = useCrmStore();
  const sourceQuotation = quotationId
    ? quotations.find((q) => q.id === quotationId)
    : undefined;
  const existingConvertedSo = quotationId
    ? salesOrders.find((s) => s.quotationId === quotationId && s.status !== "Cancelled")
    : undefined;

  const [activeTab, setActiveTab] = React.useState("details");
  const [partyValue, setPartyValue] = React.useState("");
  const [salesExecutive, setSalesExecutive] = React.useState("");
  const [backupExecutive, setBackupExecutive] = React.useState("");
  const [status, setStatus] = React.useState<"Draft" | "Confirmed" | "Submitted">(
    sourceQuotation ? "Confirmed" : "Draft"
  );
  const { approvedOrderId, setApprovedOrderId } = React.useContext(SalesOrderEditContext);
  const editApproved = approvedOrderId === "new";
  const isEditable =
    status === "Draft" || (status === "Confirmed" && editApproved);
  const slips: SalesSlip[] = React.useMemo(() => {
    if (!existingConvertedSo) return [];
    const dcSlips: SalesSlip[] = deliveryChallans
      .filter((dc) => dc.salesOrderId === existingConvertedSo.id)
      .map((dc) => ({
        id: dc.id,
        type: "DC Slip",
        facility: dc.items.some((i) => i.storeQty > 0) ? "Store" : "Warehouse",
        items: dc.items.map((it) => {
          const itemObj = items.find((s) => s.id === it.itemId);
          return {
            name: itemObj?.itemName ?? it.itemId,
            qty: String(it.qty),
            uom: itemObj?.uom ?? "PCS",
            warehouseQty: String(it.warehouseQty),
            storeQty: String(it.storeQty),
          };
        }),
      }));
    const sampleSlips: SalesSlip[] = samples
      .filter((smp) => smp.salesOrderId === existingConvertedSo.id)
      .map((smp) => ({
        id: smp.id,
        type: "Sample Slip",
        facility: smp.items.some((i) => i.storeQty > 0) ? "Store" : "Warehouse",
        items: smp.items.map((it) => {
          const itemObj = items.find((s) => s.id === it.itemId);
          return {
            name: itemObj?.itemName ?? it.itemId,
            qty: String(it.qty),
            uom: itemObj?.uom ?? "PCS",
            warehouseQty: String(it.warehouseQty),
            storeQty: String(it.storeQty),
          };
        }),
      }));
    return [...dcSlips, ...sampleSlips];
  }, [deliveryChallans, existingConvertedSo, items, samples]);
  const [activeSlip, setActiveSlip] = React.useState<SalesSlip | null>(null);
  const [folderOpen, setFolderOpen] = React.useState(false);
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains("dark"));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  const [orderItems, setOrderItems] = React.useState<SalesCartRow[]>(() => {
    if (sourceQuotation && sourceQuotation.items && sourceQuotation.items.length > 0) {
      return getQuotationSalesOrderItems(sourceQuotation).map((qItem, idx) => ({
        id: `so-${Date.now()}-${idx}`,
        item: qItem.itemId,
        qty: String(qItem.qty),
        accessoryQuantities: quotationAccessoryQuantities(qItem),
        price: String(qItem.rate),
        remarks: qItem.remarks,
        fromQuotation: true,
      }));
    }
    return [
      {
        id: "so-1",
        item: "",
        qty: "1",
        price: "",
      },
    ];
  });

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
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    window.addEventListener("open-material-return", onOpenPayment);
    return () => {
      window.removeEventListener("open-record-payment", onOpenPayment);
      window.removeEventListener("open-material-return", onOpenPayment);
    };
  }, []);

  const persistSalesOrder = React.useCallback(
    (nextStatus: "Draft" | "Confirmed" | "Submitted") => {
      if (existingConvertedSo) {
        toast.error(
          `Quotation ${quotationId} is already converted to ${existingConvertedSo.id}.`
        );
        router.push(`/dashboard/selling/sales-order/${existingConvertedSo.id}`);
        return;
      }
      const partyLabel =
        partyOptions.find((p) => p.value === partyValue)?.label.replace(/\s*\((Customer|Lead)\)$/, "") ||
        sourceQuotation?.partyName ||
        "";
      if (!partyLabel) {
        toast.error("Please select a Customer or Lead before saving.");
        return;
      }
      const validLines = salesCartOrderLines(orderItems, items);
      if (!validLines) return;
      const saved = saveSalesOrder({
        quotationId: quotationId ?? "",
        enquiryId: sourceQuotation?.enquiryId,
        partyName: partyLabel,
        salesExecutive: salesExecutive || sourceQuotation?.salesExecutive || "",
        backupExecutive: backupExecutive || undefined,
        date: new Date().toISOString().slice(0, 10),
        status: nextStatus,
        items: validLines,
      });
      if (nextStatus === "Confirmed") {
        recordLifecycleActivity(saved.id, "Sales Order", "confirmed");
      }
      toast.success(
        nextStatus === "Confirmed"
          ? `Sales Order ${saved.id} confirmed and pushed to procurement.`
          : `Sales Order ${saved.id} saved as ${nextStatus}.`
      );
      if (nextStatus === "Confirmed" && editApproved) setApprovedOrderId(saved.id);
      router.push(`/dashboard/selling/sales-order/${saved.id}`);
    },
    [
      backupExecutive,
      editApproved,
      setApprovedOrderId,
      existingConvertedSo,
      items,
      orderItems,
      partyOptions,
      partyValue,
      quotationId,
      router,
      salesExecutive,
      saveSalesOrder,
      recordLifecycleActivity,
      sourceQuotation,
    ]
  );

  React.useEffect(() => {
    function onSave() {
      persistSalesOrder(status);
    }
    window.addEventListener("save-sales-order", onSave);
    return () => window.removeEventListener("save-sales-order", onSave);
  }, [persistSalesOrder, status]);

  React.useEffect(() => {
    const reportStatus = (detail: typeof status | null) => {
      window.dispatchEvent(new CustomEvent("new-sales-order-status", { detail }));
    };
    reportStatus(status);
    return () => reportStatus(null);
  }, [status]);

  React.useEffect(() => {
    if (status !== "Confirmed") return;
    const submit = () => {
      setStatus("Submitted");
      setApprovedOrderId(null);
      toast.success("Sales Order submitted.");
    };
    window.addEventListener("submit-new-sales-order", submit);
    return () => window.removeEventListener("submit-new-sales-order", submit);
  }, [setApprovedOrderId, status]);

  React.useEffect(() => {
    if (status !== "Draft") return;
    const confirm = () => persistSalesOrder("Confirmed");
    window.addEventListener("confirm-sales-order", confirm);
    return () => window.removeEventListener("confirm-sales-order", confirm);
  }, [persistSalesOrder, status]);

  return (
    <>
      <div className="w-full min-w-0 space-y-5 lg:w-[calc(100%_-_14rem)]">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList variant="line">
              <TabsTrigger value="details">Details</TabsTrigger>
              <TabsTrigger value="order">Sales Cart</TabsTrigger>
              <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
              <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="details" className="mt-4">
            <fieldset
              disabled={!isEditable}
              className="grid max-w-2xl grid-cols-1 gap-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md sm:grid-cols-2"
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
                  onValueChange={setPartyValue}
                  placeholder="Select customer or lead"
                  noOptionsText="No customers or leads available."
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

          <TabsContent value="order" className="mt-4 w-full min-w-0 max-w-full">
            <SalesCartEditor
              rows={orderItems}
              onChangeRows={setOrderItems}
              disableAdd={!isEditable}
              locked={!isEditable}
              activeSlipFilter={activeSlip}
              onClearSlipFilter={() => {
                setActiveSlip(null);
                setFolderOpen(false);
              }}
            />
          </TabsContent>

          <TabsContent value="timeline" className="mt-4">
            <ActivityTimeline
              stage="Sales Order"
              recordId={existingConvertedSo?.id ?? sourceQuotation?.id}
            />
          </TabsContent>

          <TabsContent value="ledgers" keepMounted className="mt-4">
            <LedgersTab
              salesOrderId={existingConvertedSo?.id}
              quotationId={quotationId ?? undefined}
              slips={slips}
            />
          </TabsContent>
        </Tabs>
      </div>

      <aside className="absolute right-6 top-6 z-40 w-48 max-lg:contents sm:right-8">
        {activeTab === "order" && slips.length > 0 && (
          <FloatingSlipsFolder>
            <Folder
              size={0.45}
              tilt={0}
              color={isDark ? "#ffffff" : "#2563EB"}
              label={undefined}
              intro={false}
              items={slips.map((slip) => ({
                title: slip.id,
                className:
                  slip.type === "DC Slip" ? "slip-doc-dc" : "slip-doc-sample",
                onClose:
                  activeSlip?.id === slip.id
                    ? () => {
                        setActiveSlip(null);
                        setFolderOpen(false);
                      }
                    : undefined,
              }))}
              onItemClick={(_item: unknown, index: number) => {
                const slip = slips[index];
                if (slip) {
                  setActiveSlip((prev) => (prev?.id === slip.id ? null : slip));
                }
              }}
              open={folderOpen}
              onOpenChange={(nextOpen: boolean) => {
                setFolderOpen(nextOpen);
                if (!nextOpen) setActiveSlip(null);
              }}
              draggable={false}
              onItemDrop={undefined}
              style={undefined}
            >
              {null}
            </Folder>
          </FloatingSlipsFolder>
        )}
      </aside>

      <Dialog
        open={false}
        onOpenChange={(open) => {
          if (!open) setActiveSlip(null);
        }}
      >
        <DialogContent className="max-w-md border-border/60 bg-background/85 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="font-mono">{activeSlip?.id}</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${activeSlip?.type === "DC Slip"
                  ? "bg-[#FCE7F3] text-[#9D174D] dark:bg-[#EC4899]/15 dark:text-[#F472B6]"
                  : "bg-[#CFFAFE] text-[#155E75] dark:bg-[#06B6D4]/15 dark:text-[#22D3EE]"
                  }`}
              >
                {activeSlip?.type}
              </span>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Source Facility:{" "}
              <span className="font-medium text-foreground">
                {activeSlip && facilities[activeSlip.facility].name}
              </span>
            </p>
            <div className="overflow-x-auto rounded-md border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow className="border-border/60 hover:bg-transparent">
                    <TableHead className="text-xs">Item</TableHead>
                    <TableHead className="w-20 text-right text-xs">
                      Qty
                    </TableHead>
                    <TableHead className="w-16 text-xs">UOM</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeSlip?.items.map((it, i) => (
                    <TableRow key={i} className="border-border/60">
                      <TableCell className="text-xs font-medium">
                        {it.name}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {it.qty}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {it.uom}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function NewSalesOrderPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
