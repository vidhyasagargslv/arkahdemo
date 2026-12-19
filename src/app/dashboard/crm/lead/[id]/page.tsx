"use client";

import { useParams } from "next/navigation";

import { LeadForm } from "@/components/crm/lead-form";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const { leads, hydrated } = useCrmStore();
  const lead = leads.find((item) => item.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={lead}>
      {(record) => <LeadForm initialLead={record} />}
    </StoreRecordGate>
  );
}