"use client";

import { useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function MasterCreateDialog({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const contentRef = useRef<HTMLDivElement>(null);

  function close() {
    router.back();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }} disablePointerDismissal>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-5 overflow-hidden border border-border/60 bg-background/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] backdrop-blur-md dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)] sm:w-[38rem] sm:max-w-[calc(100vw-2rem)] lg:has-[[data-registration-details]]:w-[62rem] motion-safe:transition-[width] motion-safe:ease-out motion-safe:duration-300">
        <DialogHeader className="border-b border-border/60 pb-3 pr-8">
          <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
        </DialogHeader>
        <div ref={contentRef} className="min-w-0 overflow-auto p-1 [&_aside]:hidden [&_form]:w-full [&_form]:max-w-none [&_form]:border-0 [&_form]:bg-transparent [&_form]:p-0 [&_form]:backdrop-blur-none">
          {children}
        </div>
        <DialogFooter className="bg-transparent">
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="button" variant="saveSubmit" onClick={() => contentRef.current?.querySelector("form")?.requestSubmit()}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
