"use client";

import { useParams } from "next/navigation";

import { ItemForm } from "@/components/stock/item-form";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";


export default function MockItemDetailPage() {
  const params = useParams<{ id: string }>();
  const { mockItems, hydrated } = useCrmStore();
  const record = mockItems.find((item) => item.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={record}>
      {(record) => <ItemForm initialItem={record} mock />}
    </StoreRecordGate>
  );
}
