"use client";

import { useSearchParams } from "next/navigation";
import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { ItemForm } from "@/components/stock/item-form";

function NewRecordContent() {
  const isAccessory = useSearchParams().get("accessory") === "1";
  return <ItemForm mock defaultItemGroup={isAccessory ? "Accessories" : undefined} />;
}

export default function NewItemPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
