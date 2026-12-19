"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export const SLIP_DIALOG_FRAME_CLASSES = "max-h-[calc(100dvh-2rem)] overflow-y-auto border border-border/60 bg-background/85 backdrop-blur-xl sm:max-w-[calc(100vw-2rem)] xl:max-w-6xl";

export function SlipCreationDialog({ title, open, onClose, children }: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }} disablePointerDismissal>
      <DialogContent className={`${SLIP_DIALOG_FRAME_CLASSES} gap-0 p-0`}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
