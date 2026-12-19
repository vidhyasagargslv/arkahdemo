"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { GrnForm } from "@/components/buying/grn-form";

function NewRecordContent() {
  return <GrnForm />;
}

export default function NewGrnPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
