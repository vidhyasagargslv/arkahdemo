"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";

import { ActivityTimeline, useOpenFollowUp } from "@/components/sales/activity-timeline";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import { TallyMapper } from "@/components/selling/tally-mapper";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore, type FinalOrderRecord } from "@/lib/crm-store";

function FinalOrderDetailContent({
  finalOrder,
}: {
  finalOrder: FinalOrderRecord;
}) {
  const { customers, leads } = useCrmStore();

  const matchedCustomer = customers.find(
    (c) => c.name === finalOrder.partyName
  );
  const matchedLead = leads.find((l) => l.name === finalOrder.partyName);

  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = React.useState("details");
  useOpenFollowUp(React.useCallback(() => setActiveTab("timeline"), []));

  React.useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "ledgers") setActiveTab(tab);
    if (tab === "billing" || tab === "tally-mapper") setActiveTab("billing");
  }, [searchParams]);

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    window.addEventListener("open-material-return", onOpenPayment);
    return () => {
      window.removeEventListener("open-record-payment", onOpenPayment);
      window.removeEventListener("open-material-return", onOpenPayment);
    };
  }, []);

  const [partyValue, setPartyValue] = React.useState<string>(
    matchedCustomer
      ? `customer:${matchedCustomer.id}`
      : matchedLead
        ? `lead:${matchedLead.id}`
        : ""
  );
  const [salesExecutive, setSalesExecutive] = React.useState(
    finalOrder.salesExecutive
  );
  const [backupExecutive, setBackupExecutive] = React.useState(
    matchedCustomer?.backupExecutive ?? matchedLead?.backupExecutive ?? ""
  );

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

  const billingItems = finalOrder.items ?? [];
  const subtotal = finalOrder.totalExGst ?? billingItems.reduce((sum, line) => sum + line.qty * line.rate, 0);
  const billingRows = new Map<string, (typeof billingItems)[number]>();
  for (const [index, line] of billingItems.entries()) {
    const key = line.nonStock
      ? `non-stock-${index}`
      : JSON.stringify([line.itemId, line.uom ?? null, line.rate]);
    const existing = billingRows.get(key);
    billingRows.set(key, existing ? { ...existing, qty: existing.qty + line.qty } : line);
  }

  const quickLinks = [
    { id: finalOrder.salesOrderId, route: "sales-order", label: "Sales Order" },
  ].filter((link) => link.id);

  return (
    <div className="flex w-full flex-col gap-8 lg:flex-row">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full min-w-0 flex-1">
        <TabsList variant="line">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
          <TabsTrigger value="timeline">Activity Timeline</TabsTrigger>
          <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="mt-4">
          <fieldset
            disabled={finalOrder.status !== "Draft"}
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

        <TabsContent value="timeline" className="mt-4">
          <ActivityTimeline
            stage="Final Order"
            recordId={finalOrder.id}
            recordHref={`/dashboard/selling/final-order/${finalOrder.id}`}
          />
        </TabsContent>

        <TabsContent value="ledgers" className="mt-4">
          <LedgersTab
            salesOrderId={finalOrder.salesOrderId}
            quotationId={finalOrder.quotationId}
            partyName={finalOrder.partyName}
            stage="Final Order"
          />
        </TabsContent>

        <TabsContent value="billing" className="mt-4 rounded-lg border border-border/60 bg-background/35">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>UOM</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Amount (excl. GST)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from(billingRows, ([key, line]) => (
                <TableRow key={key}>
                  <TableCell>{line.itemName ?? line.itemId}</TableCell>
                  <TableCell>{line.uom ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{line.nonStock ? "—" : line.qty}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(line.rate)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(line.qty * line.rate)}</TableCell>
                </TableRow>
              ))}
              {billingItems.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                    No billing items recorded.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            {(billingItems.length > 0 || finalOrder.totalAmount !== undefined) && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4}>Subtotal (excl. GST)</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCurrency(subtotal)}</TableCell>
                </TableRow>
                {finalOrder.totalAmount !== undefined && (
                  <TableRow>
                    <TableCell colSpan={4}>Total (incl. GST)</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(finalOrder.totalAmount)}</TableCell>
                  </TableRow>
                )}
              </TableFooter>
            )}
          </Table>
        </TabsContent>
      </Tabs>
      {(quickLinks.length > 0 || activeTab === "billing") && (
        <aside className={activeTab === "billing" ? "w-full space-y-4 lg:w-72 lg:shrink-0" : "self-start lg:w-48 lg:shrink-0"}>
          {quickLinks.length > 0 && (
          <div className="border-l border-border/60 pl-4">
          <h2 className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Links
          </h2>
          <nav aria-label="Quick Links" className="flex flex-col gap-0.5">
            {quickLinks.map(({ id, route, label }) => (
              <Link
                key={route}
                href={`/dashboard/selling/${route}/${encodeURIComponent(id)}`}
                aria-label={`${label} ${id}`}
                className="flex items-center justify-between gap-3 rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground"
              >
                {id}
                <ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            ))}
          </nav>
          </div>
          )}
          {activeTab === "billing" && (
          <TallyMapper
            compact
            finalOrderId={finalOrder.id}
            initialInvoiceNumber={finalOrder.tallyInvoiceId}
            onSaved={() => {
              const returnTo = new URLSearchParams(window.location.search).get("returnTo");
              if (returnTo && /^\/dashboard\/selling\/(sales-order|quotation|final-order)\/[\w-]+$/.test(returnTo)) {
                router.replace(`${returnTo}?tab=ledgers`);
              }
            }}
          />
          )}
        </aside>
      )}
    </div>
  );
}

export default function FinalOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { finalOrders, hydrated } = useCrmStore();
  const finalOrder = finalOrders.find((f) => f.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={finalOrder}>
      {(record) => (
        <React.Suspense>
          <FinalOrderDetailContent finalOrder={record} />
        </React.Suspense>
      )}
    </StoreRecordGate>
  );
}
