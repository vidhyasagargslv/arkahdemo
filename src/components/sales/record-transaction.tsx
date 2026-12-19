"use client";

import * as React from "react";
import { useCrmStore } from "@/lib/crm-store";
import { filterLifecycleRecords } from "@/lib/sales-lifecycle-engine";
import { formatCurrency } from "@/lib/format";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar as CalendarIcon,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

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
import type { SalesStage } from "@/components/sales/activity-timeline";

type Direction = "MoneyIn" | "MoneyOut" | "Adjustment";
type MoneyInType = "Received";
type MoneyOutType = "Refund";
type AdjustmentType = "Credit Note" | "Debit Note";
type SubType = MoneyInType | MoneyOutType | AdjustmentType;

interface TransactionRow {
  id: string;
  direction: Direction;
  subType: SubType;
  amount: number;
  date: Date;
  stage: SalesStage;
  notes: string;
}

const SUB_TYPES: Record<Direction, readonly SubType[]> = {
  MoneyIn: ["Received"],
  MoneyOut: ["Refund"],
  Adjustment: ["Credit Note", "Debit Note"],
};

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

function DirectionSelect({
  value,
  onChange,
  className,
}: {
  value: Direction;
  onChange: (next: Direction) => void;
  className?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v) onChange(v as Direction);
      }}
    >
      <SelectTrigger
        className={
          className ??
          "h-8 w-full border-border/60 bg-background/40 text-xs"
        }
      >
        <SelectValue>
          {(val) =>
            val === "MoneyIn" ? (
              <span className="flex items-center gap-1.5">
                <ArrowDownLeft className="h-3.5 w-3.5 text-[#40c057]" />
                Money In
              </span>
            ) : val === "MoneyOut" ? (
              <span className="flex items-center gap-1.5">
                <ArrowUpRight className="h-3.5 w-3.5 text-[#e24c4c]" />
                Money Out
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-amber-500" />
                Adjustment
              </span>
            )
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectItem value="MoneyIn">
          <span className="flex items-center gap-1.5">
            <ArrowDownLeft className="h-3.5 w-3.5 text-[#40c057]" />
            Money In
          </span>
        </SelectItem>
        <SelectItem value="MoneyOut">
          <span className="flex items-center gap-1.5">
            <ArrowUpRight className="h-3.5 w-3.5 text-[#e24c4c]" />
            Money Out
          </span>
        </SelectItem>
        <SelectItem value="Adjustment">
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-500" />
            Adjustment
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}

function SubTypeSelect({
  direction,
  value,
  onChange,
  className,
}: {
  direction: Direction;
  value: SubType;
  onChange: (next: SubType) => void;
  className?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v) onChange(v as SubType);
      }}
    >
      <SelectTrigger
        className={
          className ??
          "h-8 w-full border-border/60 bg-background/40 text-xs"
        }
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {SUB_TYPES[direction].map((t) => (
          <SelectItem key={t} value={t}>
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function RecordTransaction({
  stage = "Enquiry",
  salesOrderId = "",
  quotationId,
  enquiryId,
  partyName = "",
  onClose,
}: {
  stage?: SalesStage;
  salesOrderId?: string;
  quotationId?: string;
  enquiryId?: string;
  partyName?: string;
  onClose?: () => void;
}) {
  const { financialTransactions, recordFinancialTransaction } = useCrmStore();
  const [rows, setRows] = React.useState<TransactionRow[]>([]);
  const [draftDirection, setDraftDirection] =
    React.useState<Direction>("MoneyIn");
  const [draftSubType, setDraftSubType] = React.useState<SubType>("Received");
  const [draftAmount, setDraftAmount] = React.useState("");
  const [draftDate, setDraftDate] = React.useState<Date>(() => new Date());
  const [draftNotes, setDraftNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const [creditNoteId, setCreditNoteId] = React.useState("");
  const isCreditNote = draftDirection === "Adjustment" && draftSubType === "Credit Note";
  const pendingNotes = filterLifecycleRecords(financialTransactions, {
    salesOrderId,
    quotationId,
    enquiryId,
  }).filter((record) => record.type === "Credit Note" && record.status === "Pending");
  const selectedNote = pendingNotes.find((record) => record.id === creditNoteId);

  function handleDraftDirectionChange(next: Direction) {
    setDraftDirection(next);
    setDraftSubType(SUB_TYPES[next][0]);
  }

  function handleAddRow() {
    setError(null);
    if (isCreditNote && (creditNoteId || pendingNotes.length > 0) && !selectedNote) {
      setError("Select the pending credit note to complete.");
      return;
    }
    const num = Number(draftAmount);
    if (!draftAmount || Number.isNaN(num) || num <= 0) {
      setError("Please enter a valid amount.");
      return;
    }

    const dateStr = draftDate.toISOString().slice(0, 10);
    const txType =
      draftDirection === "MoneyIn"
        ? "Payment"
        : draftDirection === "MoneyOut"
          ? "Refund"
          : draftSubType === "Debit Note"
            ? "Debit Note"
            : "Credit Note";

    const res = recordFinancialTransaction({
      salesOrderId,
      quotationId,
      enquiryId,
      partyName,
      date: dateStr,
      type: txType,
      amount: num,
      mode: draftSubType,
      remarks: draftNotes.trim() || selectedNote?.remarks || `${draftSubType} recorded at ${stage} stage`,
      status: "Finalized",
    }, isCreditNote ? selectedNote?.id : undefined);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDraftAmount("");
    setDraftNotes("");
    setCreditNoteId("");
  }

  function updateRow(
    id: string,
    patch: Partial<Omit<TransactionRow, "id" | "stage">>
  ) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const nextDirection = patch.direction ?? row.direction;
        const nextSubType =
          patch.direction && patch.direction !== row.direction
            ? SUB_TYPES[patch.direction][0]
            : (patch.subType ?? row.subType);
        return {
          ...row,
          ...patch,
          direction: nextDirection,
          subType: nextSubType,
        };
      })
    );
  }

  function deleteRow(id: string) {
    setRows((prev) => prev.filter((row) => row.id !== id));
  }

  const totalIn = rows
    .filter((r) => r.direction === "MoneyIn")
    .reduce((sum, r) => sum + r.amount, 0);
  const totalOut = rows
    .filter((r) => r.direction === "MoneyOut")
    .reduce((sum, r) => sum + r.amount, 0);

  return (
    <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Record Payment</h3>
          <Badge variant="outline" className="text-[10px]">
            {stage}
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          {rows.length > 0 && (
            <div className="flex items-center gap-4 text-xs">
              <span className="text-muted-foreground">
                In:{" "}
                <span className="font-semibold text-[#40c057] tabular-nums">
                  +{formatCurrency(totalIn)}
                </span>
              </span>
              <span className="text-muted-foreground">
                Out:{" "}
                <span className="font-semibold text-[#e24c4c] tabular-nums">
                  −{formatCurrency(totalOut)}
                </span>
              </span>
            </div>
          )}
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close Record Payment"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {isCreditNote && pendingNotes.length > 0 && (
        <div className="space-y-2">
          <label htmlFor="pending-credit-note" className="text-sm font-medium">
            Pending Credit Note and Sales Return
          </label>
          <Select value={selectedNote?.id ?? ""} onValueChange={(value) => setCreditNoteId(value ?? "")}>
            <SelectTrigger id="pending-credit-note" className="w-full sm:w-80">
              <SelectValue placeholder="Select pending credit note" />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} align="start">
              {pendingNotes.map((note) => (
                <SelectItem key={note.id} value={note.id}>
                  {note.id}{note.reference ? ` · ${note.reference}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="overflow-x-auto rounded-md border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-[150px]">Flow</TableHead>
              <TableHead className="w-[140px]">Type</TableHead>
              <TableHead className="w-[160px]">Date</TableHead>
              <TableHead className="w-[150px]">Amount (₹)</TableHead>
              <TableHead className="min-w-[200px]">Reference / Notes</TableHead>
              <TableHead className="w-[90px] text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {/* Inline entry row */}
            <TableRow className="border-border/60 bg-white/[0.03] hover:bg-white/[0.04]">
              <TableCell>
                <DirectionSelect
                  value={draftDirection}
                  onChange={handleDraftDirectionChange}
                />
              </TableCell>
              <TableCell>
                <SubTypeSelect
                  direction={draftDirection}
                  value={draftSubType}
                  onChange={setDraftSubType}
                />
              </TableCell>
              <TableCell>
                <DateCellPicker date={draftDate} onChange={setDraftDate} />
              </TableCell>
              <TableCell>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={draftAmount}
                  onChange={(e) => setDraftAmount(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddRow();
                    }
                  }}
                  className="h-8 border-border/60 bg-background/40 text-xs tabular-nums"
                />
              </TableCell>
              <TableCell>
                <Input
                  placeholder="UTR, reference, or notes..."
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddRow();
                    }
                  }}
                  className="h-8 border-border/60 bg-background/40 text-xs"
                />
              </TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleAddRow}
                  className="h-8 gap-1 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </TableCell>
            </TableRow>

            {/* Recorded rows (directly editable) */}
            {rows.map((row) => (
                <TableRow key={row.id} className="border-border/60">
                  <TableCell>
                    <DirectionSelect
                      value={row.direction}
                      onChange={(v) => updateRow(row.id, { direction: v })}
                      className="h-8 w-full border-border/60 bg-background/30 text-xs"
                    />
                  </TableCell>
                  <TableCell>
                    <SubTypeSelect
                      direction={row.direction}
                      value={row.subType}
                      onChange={(v) => updateRow(row.id, { subType: v })}
                      className="h-8 w-full border-border/60 bg-background/30 text-xs"
                    />
                  </TableCell>
                  <TableCell>
                    <DateCellPicker
                      date={row.date}
                      onChange={(d) => updateRow(row.id, { date: d })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={row.amount}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val) && val >= 0) {
                          updateRow(row.id, { amount: val });
                        }
                      }}
                      className="h-8 border-border/60 bg-background/30 text-xs tabular-nums"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={row.notes}
                      placeholder="Notes..."
                      onChange={(e) =>
                        updateRow(row.id, { notes: e.target.value })
                      }
                      className="h-8 border-border/60 bg-background/30 text-xs"
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => deleteRow(row.id)}
                      aria-label="Delete transaction"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
