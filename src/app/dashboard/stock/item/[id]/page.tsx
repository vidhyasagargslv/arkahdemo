"use client";

import { useParams } from "next/navigation";

import { ItemForm } from "@/components/stock/item-form";
import { StoreRecordGate } from "@/components/shared/store-record-gate";
import { useCrmStore } from "@/lib/crm-store";

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const { stockItems: items, hydrated } = useCrmStore();
  const item = items.find((i) => i.id === params.id);

  return (
    <StoreRecordGate hydrated={hydrated} record={item}>
      {(record) => <ItemForm initialItem={record} />}
    </StoreRecordGate>
  );
}