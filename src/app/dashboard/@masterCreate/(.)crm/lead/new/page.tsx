import NewRecordPage from "@/app/dashboard/crm/lead/new/page";
import { MasterCreateDialog } from "@/components/shared/master-create-dialog";

export default function NewRecordModal() {
  return (
    <MasterCreateDialog title="New Lead">
      <NewRecordPage />
    </MasterCreateDialog>
  );
}
