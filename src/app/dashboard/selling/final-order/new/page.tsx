"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ActivityTimeline } from "@/components/sales/activity-timeline";
import { LedgersTab } from "@/components/sales/ledgers-tab";
import { TallyMapper } from "@/components/selling/tally-mapper";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCrmStore } from "@/lib/crm-store";

function NewRecordContent() {
  const router = useRouter();
  const { customers, leads, addFinalOrder } = useCrmStore();
  const [activeTab, setActiveTab] = React.useState("details");

  React.useEffect(() => {
    const onOpenPayment = () => setActiveTab("ledgers");
    window.addEventListener("open-record-payment", onOpenPayment);
    window.addEventListener("open-material-return", onOpenPayment);
    return () => {
      window.removeEventListener("open-record-payment", onOpenPayment);
      window.removeEventListener("open-material-return", onOpenPayment);
    };
  }, []);

  const [partyValue, setPartyValue] = React.useState("");
  const [salesExecutive, setSalesExecutive] = React.useState("");
  const [backupExecutive, setBackupExecutive] = React.useState("");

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
      return c ? { name: c.name, mobile: c.mobile, type: c.type } : null;
    }
    const l = leads.find((item) => item.id === id);
    return l ? { name: l.name, mobile: l.mobile, type: l.type } : null;
  }, [partyValue, customers, leads]);

  React.useEffect(() => {
    function save() {
      if (!selectedParty || !salesExecutive) {
        toast.error("Select a party and sales executive.");
        return;
      }
      const order = addFinalOrder({
        salesOrderId: "",
        quotationId: "",
        partyName: selectedParty.name,
        salesExecutive,
      });
      toast.success(`Saved Final Order ${order.id}.`);
      router.push(`/dashboard/selling/final-order/${order.id}`);
    }

    window.addEventListener("save-new-final-order", save);
    return () => window.removeEventListener("save-new-final-order", save);
  }, [addFinalOrder, router, salesExecutive, selectedParty]);

  const executiveOptions = [
    { value: "Vikram Desai", label: "Vikram Desai" },
    { value: "Neha Kulkarni", label: "Neha Kulkarni" },
    { value: "Siddharth Rao", label: "Siddharth Rao" },
    { value: "Ananya Sharma", label: "Ananya Sharma" },
  ];

  return (
    <div className="w-full space-y-5 lg:pr-56">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList variant="line">
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="tally-mapper">Billing</TabsTrigger>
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
          </div>
        </TabsContent>

        <TabsContent value="timeline" className="mt-4">
          <ActivityTimeline stage="Final Order" />
        </TabsContent>

        <TabsContent value="ledgers" className="mt-4">
          <LedgersTab
            partyName={selectedParty?.name}
            stage="Final Order"
          />
        </TabsContent>

        <TabsContent value="tally-mapper" className="mt-4">
          <TallyMapper />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function NewFinalOrderPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
