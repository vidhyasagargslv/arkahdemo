"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCrmStore } from "@/lib/crm-store";

export default function ConfigurationSettingsPage() {
  const { resetDemoData } = useCrmStore();
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  function handleReset() {
    if (!resetDemoData()) {
      toast.error("Could not clear demo data. Check your browser storage settings.");
      return;
    }
    setConfirmOpen(false);
    toast.success("Demo data cleared.");
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="space-y-3 rounded-lg border border-border/60 bg-background/35 p-5 backdrop-blur-md">
        <div>
          <h3 className="text-sm font-semibold">Demo Data Management</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Reset Demo Data clears records from this browser and starts CRM,
            Selling, Buying, and Stock with a clean slate.
          </p>
        </div>

        <div className="pt-1">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setConfirmOpen(true)}
            className="gap-1.5"
            data-testid="reset-demo-data"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Data
          </Button>
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md border-border/60 bg-background/85 backdrop-blur-xl">
          <DialogHeader>
            <DialogTitle>Reset Demo Data</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This permanently deletes the sample records and all records you
            created in this browser. The app will start with an empty dataset.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleReset}
              data-testid="confirm-reset-demo-data"
            >
              Yes, Reset Data
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
