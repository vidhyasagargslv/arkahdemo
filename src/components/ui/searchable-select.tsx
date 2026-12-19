"use client";

import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SearchableOption {
  value: string;
  label: string;
}

export interface SearchableGroup {
  label: string;
  options: SearchableOption[];
}

interface SearchableSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  noOptionsText?: string;
  "aria-invalid"?: boolean;
  options?: SearchableOption[];
  groups?: SearchableGroup[];
  footerAction?: {
    label: React.ReactNode;
    onSelect: () => void;
  };
  className?: string;
}

export function SearchableSelect({
  id,
  value,
  onValueChange,
  placeholder = "Select...",
  searchPlaceholder = "Search...",
  emptyText = "No results found.",
  noOptionsText = "No options available.",
  "aria-invalid": ariaInvalid,
  options = [],
  groups,
  footerAction,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);

  const allOptions = React.useMemo(() => {
    if (groups) {
      return groups.flatMap((g) => g.options);
    }
    return options;
  }, [groups, options]);

  const hasOptions = allOptions.length > 0;
  const selectedLabel = allOptions.find((opt) => opt.value === value)?.label;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            variant="outline"
            role="combobox"
            aria-invalid={ariaInvalid}
            aria-expanded={open}
            className={cn(
              "h-8 w-full justify-between border-border/60 !bg-background/35 px-2.5 font-normal",
              !selectedLabel && "text-muted-foreground",
              className
            )}
          >
            <span className="truncate">{selectedLabel ?? placeholder}</span>
            <ChevronsUpDown
              className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50"
              aria-hidden="true"
            />
          </Button>
        }
      />
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-[var(--anchor-width)] overflow-hidden rounded-lg border-border/60 bg-white p-0 shadow-xl dark:bg-zinc-950"
      >
        {!hasOptions && !footerAction ? (
          <p role="status" className="px-3 py-2.5 text-sm text-muted-foreground">
            {noOptionsText}
          </p>
        ) : (
          <Command className="bg-transparent">
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList>
              <CommandEmpty>{emptyText}</CommandEmpty>
              {hasOptions && (groups ? (
                groups.filter((group) => group.options.length > 0).map((group) => (
                  <CommandGroup key={group.label} heading={group.label}>
                    {group.options.map((option) => (
                      <CommandItem
                        key={option.value}
                        value={`${group.label} ${option.label}`}
                        onSelect={() => {
                          onValueChange(option.value);
                          setOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-3.5 w-3.5",
                            value === option.value ? "opacity-100" : "opacity-0"
                          )}
                          aria-hidden="true"
                        />
                        {option.label}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))
              ) : (
                <CommandGroup>
                  {options.map((option) => (
                    <CommandItem
                      key={option.value}
                      value={option.label}
                      onSelect={() => {
                        onValueChange(option.value);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-3.5 w-3.5",
                          value === option.value ? "opacity-100" : "opacity-0"
                        )}
                        aria-hidden="true"
                      />
                      {option.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
              {footerAction && (
                <>
                  {hasOptions && <CommandSeparator />}
                  <CommandGroup>
                    <CommandItem
                      value="__footer_action__"
                      onSelect={() => {
                        setOpen(false);
                        footerAction.onSelect();
                      }}
                      className="font-medium text-primary"
                    >
                      {footerAction.label}
                    </CommandItem>
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}
