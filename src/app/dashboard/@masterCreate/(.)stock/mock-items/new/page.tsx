import NewRecordPage from "@/app/dashboard/stock/mock-items/new/page";
import { MasterCreateDialog } from "@/components/shared/master-create-dialog";

export default function NewRecordModal() {
  return (
    <MasterCreateDialog title="New Mock Item">
      <NewRecordPage />
    </MasterCreateDialog>
  );
}
