"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { ItemForm } from "@/components/stock/item-form";
import { useSearchParams } from "next/navigation";
import { useCrmStore } from "@/lib/crm-store";

function NewRecordContent() {
  const searchParams = useSearchParams();
  const sourceMockItemId = searchParams.get("fromMockItem");
  const { mockItems } = useCrmStore();
  const sourceMockItem = mockItems.find((item) => item.id === sourceMockItemId);

  return (
    <ItemForm
      key={sourceMockItem?.id ?? "new-item"}
      prefillItem={sourceMockItem}
    />
  );
}

export default function NewItemPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
