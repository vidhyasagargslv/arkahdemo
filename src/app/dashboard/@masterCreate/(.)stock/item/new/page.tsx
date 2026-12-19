import NewRecordPage from "@/app/dashboard/stock/item/new/page";
import { MasterCreateDialog } from "@/components/shared/master-create-dialog";

export default function NewRecordModal() {
  return (
    <MasterCreateDialog title="New Item">
      <NewRecordPage />
    </MasterCreateDialog>
  );
}
