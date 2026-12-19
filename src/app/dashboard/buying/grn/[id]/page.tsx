"use client";

import { useParams } from "next/navigation";

import { GrnForm } from "@/components/buying/grn-form";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";

export default function GrnDetailPage() {
  const params = useParams<{ id: string }>();
  const { grns, hydrated } = useCrmStore();
  const grn = grns.find((g) => g.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={grn}>
      {(record) => <GrnForm key={record.id} existingGrn={record} />}
    </StoreRecordGate>
  );
}