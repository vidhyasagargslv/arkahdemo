"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";

type Props = Omit<ComponentProps<typeof Input>, "type" | "value" | "onChange" | "onBlur"> & {
  value: number;
  onQuantityChange: (quantity: number) => void;
};

/** Leave unused locations blank without losing an in-progress decimal entry. */
export function SlipQuantityInput({ value, onQuantityChange, ...props }: Props) {
  const [entry, setEntry] = useState<string | null>(null);
  const displayValue = entry !== null && Number(entry) === value ? entry : value === 0 ? "" : value;

  return (
    <Input
      {...props}
      type="number"
      value={displayValue}
      onChange={(event) => {
        const next = event.currentTarget.value;
        setEntry(next);
        onQuantityChange(Number(next));
      }}
      onBlur={() => setEntry(null)}
    />
  );
}
