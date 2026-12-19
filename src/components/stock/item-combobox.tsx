"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from "@/components/ui/combobox";
import { useCrmStore } from "@/lib/crm-store";
import type { Item } from "@/lib/items-data";

export function ItemCombobox({
  value,
  onValueChange,
  className,
  excludeIds,
  includeMockItems = false,
  stockedOnly = false,
  onCreateMockItem,
}: {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  excludeIds?: string[];
  includeMockItems?: boolean;
  stockedOnly?: boolean;
  onCreateMockItem?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const { items, stockItems, mockItems } = useCrmStore();
  const groups = React.useMemo(() => {
    const allowed = (item: Item) =>
      (!stockedOnly || item.maintainStock !== false) &&
      (item.id === value || !excludeIds?.includes(item.id));
    const options = [{ label: "Items", items: stockItems.filter(allowed) }];
    if (includeMockItems && !stockedOnly) {
      options.push({
        label: "Mock Items",
        items: mockItems.filter((item) => (item.status ?? "Open") === "Open" && allowed(item)),
      });
    }
    return options;
  }, [stockItems, mockItems, includeMockItems, excludeIds, stockedOnly, value]);
  const filteredGroups = React.useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return groups.map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const label = [item.itemName, item.itemCode, item.brand, item.itemGroup, item.maintainStock === false ? "Non-stock" : item.uom]
          .join(" ")
          .toLowerCase();
        return tokens.every((token) => label.includes(token));
      }),
    }));
  }, [groups, query]);
  const selectedItem = items.find((item) => item.id === value) ?? null;

  return (
    <Combobox
      items={groups}
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery("");
      }}
      onInputValueChange={(input, { reason }) => {
        if (reason === "input-change" || reason === "input-clear") setQuery(input);
      }}
      filteredItems={filteredGroups}
      value={selectedItem}
      onValueChange={(item: Item | null) => onValueChange(item?.id ?? "")}
      itemToStringLabel={(item: Item) => item.itemName}

    >
      <ComboboxInput
        placeholder="Search items..."
        className={`border-border/60 !bg-background/35 ${className ?? ""}`}
      />
      <ComboboxContent className="border-border/60 bg-white shadow-xl dark:bg-zinc-950">
        <ComboboxList>
          {filteredGroups.map((group) => (
            <ComboboxGroup key={group.label} items={group.items}>
              <ComboboxLabel>{group.label}</ComboboxLabel>
              <ComboboxCollection>
                {(item: Item) => (
                  <ComboboxItem key={item.id} value={item}>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{item.itemName}</span>
                      <span className="text-xs text-muted-foreground">
                        {[item.itemCode, item.brand, item.itemGroup, item.maintainStock === false ? "Non-stock" : item.uom]
                          .filter(Boolean)
                          .join(" • ")}
                      </span>
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          ))}
        </ComboboxList>
        {!stockedOnly && <div className="border-t border-border/60 p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen(false);
              setQuery("");
              if (onCreateMockItem) {
                onCreateMockItem();
              } else {
                router.push("/dashboard/stock/mock-items");
              }
            }}
            className="h-8 w-full justify-start gap-1.5 px-2 text-sm font-medium text-primary hover:text-primary"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Mock Item
          </Button>
        </div>}
      </ComboboxContent>
    </Combobox>
  );
}
