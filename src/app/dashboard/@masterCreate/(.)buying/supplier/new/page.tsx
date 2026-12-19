import NewRecordPage from "@/app/dashboard/buying/supplier/new/page";
import { MasterCreateDialog } from "@/components/shared/master-create-dialog";

export default function NewRecordModal() {
  return (
    <MasterCreateDialog title="New Supplier">
      <NewRecordPage />
    </MasterCreateDialog>
  );
}
