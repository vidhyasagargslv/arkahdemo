"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { SupplierForm } from "@/components/buying/supplier-form";

function NewRecordContent() {
  return <SupplierForm />;
}

export default function NewSupplierPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
