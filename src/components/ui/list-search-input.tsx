"use client";

import * as React from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Frosted list search field.
 * Frost lives on the wrapper (inputs often ignore backdrop-filter).
 */
export function ListSearchInput({
  className,
  inputClassName,
  ...props
}: React.ComponentProps<"input"> & {
  inputClassName?: string;
}) {
  return (
    <div
      className={cn(
        "relative w-full max-w-xs overflow-hidden rounded-lg border border-border/60",
        "bg-background/35 backdrop-blur-md",
        "shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]",
        className
      )}
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        {...props}
        className={cn(
          "border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent",
          "pl-9",
          inputClassName
        )}
      />
    </div>
  );
}
