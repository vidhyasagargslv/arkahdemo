"use client";

import { useParams } from "next/navigation";

import { SupplierForm } from "@/components/buying/supplier-form";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const { suppliers, hydrated } = useCrmStore();
  const supplier = suppliers.find((s) => s.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={supplier}>
      {(record) => <SupplierForm key={record.id} existingSupplier={record} />}
    </StoreRecordGate>
  );
}