"use client";

import * as React from "react";
import { Calendar as CalendarIcon, Plus, X } from "lucide-react";

import { useCrmStore } from "@/lib/crm-store";
import type { SalesStage } from "@/components/sales/activity-timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const EXPENSE_CATEGORIES = [
  "Transport",
  "Installation",
  "Site Visit",
  "Packaging",
  "Other",
] as const;

type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

function DateCellPicker({
  date,
  onChange,
}: {
  date: Date;
  onChange: (next: Date) => void;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full justify-start gap-1.5 border-border/60 bg-background/40 px-2.5 text-left text-xs font-normal"
          />
        }
      >
        <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">
          {date.toLocaleDateString(undefined, { dateStyle: "medium" })}
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={(d) => {
            if (d) {
              onChange(d);
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function RecordExpense({
  stage = "Sales Order",
  salesOrderId = "",
  quotationId,
  enquiryId,
  onClose,
}: {
  stage?: SalesStage;
  salesOrderId?: string;
  quotationId?: string;
  enquiryId?: string;
  onClose?: () => void;
}) {
  const { saveExpense } = useCrmStore();
  const [category, setCategory] = React.useState<ExpenseCategory>("Transport");
  const [date, setDate] = React.useState<Date>(() => new Date());
  const [amount, setAmount] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  function handleAddExpense() {
    setError(null);
    const num = Number(amount);
    if (!amount || Number.isNaN(num) || num <= 0) {
      setError("Please enter a valid amount.");
      return;
    }

    const res = saveExpense({
      salesOrderId,
      quotationId,
      enquiryId,
      date: date.toISOString().slice(0, 10),
      category,
      amount: num,
      remarks: notes.trim() || `${category} expense (${stage})`,
    });
    if (res.error) {
      setError(res.error);
      return;
    }
    setAmount("");
    setNotes("");
  }

  return (
    <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Record Expenses</h3>
          <Badge variant="outline" className="text-[10px]">
            {stage}
          </Badge>
        </div>
        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close Record Expenses"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-[150px]">Category</TableHead>
              <TableHead className="w-[160px]">Date</TableHead>
              <TableHead className="w-[150px]">Amount (₹)</TableHead>
              <TableHead className="min-w-[200px]">Particulars / Notes</TableHead>
              <TableHead className="w-[90px] text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="border-border/60 bg-white/[0.03] hover:bg-white/[0.04]">
              <TableCell>
                <Select
                  value={category}
                  onValueChange={(v) => {
                    if (v) setCategory(v as ExpenseCategory);
                  }}
                >
                  <SelectTrigger className="h-8 w-full border-border/60 bg-background/40 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell>
                <DateCellPicker date={date} onChange={setDate} />
              </TableCell>
              <TableCell>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddExpense();
                    }
                  }}
                  className="h-8 border-border/60 bg-background/40 text-xs tabular-nums"
                />
              </TableCell>
              <TableCell>
                <Input
                  placeholder="Bill #, description, or notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddExpense();
                    }
                  }}
                  className="h-8 border-border/60 bg-background/40 text-xs"
                />
              </TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddExpense}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
