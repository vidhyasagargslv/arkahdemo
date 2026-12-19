import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import { LeadForm } from "@/components/crm/lead-form";

function NewRecordContent() {
  return <LeadForm />;
}

export default function NewLeadPage() {
  return (
    <StoreRouteDraftGate>
      <NewRecordContent />
    </StoreRouteDraftGate>
  );
}
