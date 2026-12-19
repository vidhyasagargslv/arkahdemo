import NewRecordPage from "@/app/dashboard/selling/customer/new/page";
import { MasterCreateDialog } from "@/components/shared/master-create-dialog";

export default function NewRecordModal() {
  return (
    <MasterCreateDialog title="New Customer">
      <NewRecordPage />
    </MasterCreateDialog>
  );
}
