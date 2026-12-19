"use client";

import { ChevronDown } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export function QueueQtyBreakdownCell({
  requiredQty,
  orderQty,
  allocatedQty,
  reservedQty,
  pendingQty,
}: {
  requiredQty: number;
  orderQty: number;
  allocatedQty: number;
  reservedQty: number;
  pendingQty: number;
}) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold text-amber-700 tabular-nums hover:bg-foreground/5 dark:text-amber-400 dark:hover:bg-white/10"
          />
        }
      >
        {pendingQty}
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        className="w-56 bg-white p-3 shadow-xl dark:bg-zinc-950"
        align="end"
      >
        <p className="mb-2 text-xs font-semibold">Quantity Breakdown</p>
        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Shortage Qty</span>
            <span className="font-medium tabular-nums">{requiredQty}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Requested Qty</span>
            <span className="font-medium tabular-nums">{orderQty}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Allocated Qty</span>
            <span className="font-medium text-blue-700 tabular-nums dark:text-blue-400">
              {allocatedQty}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Draft Reserved Qty</span>
            <span className="font-medium text-amber-700 tabular-nums dark:text-amber-400">
              {reservedQty}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-border/50 pt-1.5">
            <span className="font-medium">Pending Qty</span>
            <span className="font-semibold text-amber-700 tabular-nums dark:text-amber-400">
              {pendingQty}
            </span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
