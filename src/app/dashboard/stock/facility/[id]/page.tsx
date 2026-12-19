"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";
import type { InventoryFacility } from "@/lib/inventory-facilities";

export default function FacilityDetailPage() {
  const params = useParams<{ id: string }>();
  const { hydrated, facilities } = useCrmStore();
  const facility = Object.values(facilities).find((entry) => entry.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={facility}>
      {(record) => <FacilityDetails key={record.id} facility={record} />}
    </StoreRecordGate>
  );
}

function FacilityDetails({ facility }: { facility: InventoryFacility }) {
  const router = useRouter();
  const [name, setName] = React.useState(facility.name);
  const [address, setAddress] = React.useState(facility.address);
  const { saveFacility } = useCrmStore();

  React.useEffect(() => {
    function onSave() {
      if (!name.trim()) {
        toast.error("Facility name is required.");
        return;
      }
      saveFacility({ ...facility, name: name.trim(), address: address.trim() });
      toast.success(`Facility "${name.trim()}" updated.`);
      router.push("/dashboard/stock/facility");
    }
    window.addEventListener("save-facility", onSave);
    return () => window.removeEventListener("save-facility", onSave);
  }, [name, address, facility, router, saveFacility]);

  return (
    <div className="max-w-xl space-y-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
      <div className="space-y-2">
        <Label htmlFor="facility-name">
          Name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="facility-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="facility-address">
          Address
        </Label>
        <Textarea
          id="facility-address"
          rows={3}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>

    </div>
  );
}
