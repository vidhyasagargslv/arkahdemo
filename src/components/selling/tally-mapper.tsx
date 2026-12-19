"use client";

import * as React from "react";
import { CalendarDays, CheckCircle2, FileText } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCrmStore } from "@/lib/crm-store";

export function TallyMapper({
  finalOrderId,
  initialInvoiceNumber = "",
  onSaved,
  compact = false,
}: {
  finalOrderId?: string;
  initialInvoiceNumber?: string;
  onSaved?: () => void;
  compact?: boolean;
}) {
  const { finalOrders, updateFinalOrderTallyInvoice } = useCrmStore();
  const order = finalOrders.find((fo) => fo.id === finalOrderId);
  const locked = Boolean(order && order.status !== "Draft");
  const savedDate = order?.tallyInvoiceDate
    ? new Date(`${order.tallyInvoiceDate}T00:00:00`)
    : undefined;
  const [invoiceNumber, setInvoiceNumber] =
    React.useState(initialInvoiceNumber);
  const [invoiceDate, setInvoiceDate] = React.useState(() => savedDate ?? new Date());
  const [datePickerOpen, setDatePickerOpen] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [mappedInvoice, setMappedInvoice] =
    React.useState(initialInvoiceNumber);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (locked) return;
    const trimmed = invoiceNumber.trim();
    if (!trimmed) {
      toast.error("Please enter a Tally Invoice Number.");
      return;
    }
    if (finalOrderId && !updateFinalOrderTallyInvoice(finalOrderId, trimmed, format(invoiceDate, "yyyy-MM-dd"))) {
      toast.error("This Final Order can no longer be edited.");
      return;
    }
    setMappedInvoice(trimmed);
    toast.success(
      finalOrderId
        ? `Tagged Tally Invoice ${trimmed} to ${finalOrderId}.`
        : `Tagged Tally Invoice ${trimmed}.`
    );
    onSaved?.();
  }

  return (
    <form
      onSubmit={handleSave}
      className="max-w-2xl space-y-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <div>
            <h3 className="text-sm font-semibold">Tally Mapper</h3>
            <p className="text-xs text-muted-foreground">
              {locked
                ? "Invoice details are locked after submission."
                : "Tag the invoice number created in Tally for this Final Order."}
            </p>
          </div>
        </div>
        {mappedInvoice ? (
          <Badge className="gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {mappedInvoice}
          </Badge>
        ) : (
          <Badge variant="secondary" className="text-xs">
            Not Mapped
          </Badge>
        )}
      </div>

      <div className={compact ? "grid gap-4" : "grid grid-cols-1 gap-4 sm:grid-cols-2"}>
        <div className="space-y-2">
          <Label htmlFor="tally-invoice-number">
            Tally Invoice Number <span className="text-destructive">*</span>
          </Label>
          <Input
            id="tally-invoice-number"
            placeholder="e.g. TALLY/2026-27/001"
            value={locked ? order?.tallyInvoiceId ?? "" : invoiceNumber}
            readOnly={locked}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            className="font-mono text-sm"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="tally-invoice-date">Tally Invoice Date</Label>
          {locked ? (
            <Input
              id="tally-invoice-date"
              value={savedDate?.toLocaleDateString("en-IN", { dateStyle: "medium" }) ?? "—"}
              readOnly
            />
          ) : (
          <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
            <PopoverTrigger
              render={<Button id="tally-invoice-date" type="button" variant="outline" className="w-full justify-start gap-2 bg-transparent font-normal" />}
            >
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
              {invoiceDate.toLocaleDateString("en-IN", { dateStyle: "medium" })}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-0">
              <Calendar
                mode="single"
                selected={invoiceDate}
                defaultMonth={invoiceDate}
                onSelect={(date) => {
                  if (!date) return;
                  setInvoiceDate(date);
                  setDatePickerOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          )}
        </div>

        {!locked && <div className="col-span-full space-y-2">
          <Label htmlFor="tally-notes">Remarks / Notes</Label>
          <Input
            id="tally-notes"
            placeholder="Optional Tally voucher or reference notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="text-sm"
          />
        </div>}
      </div>

      {!locked && <div className="flex justify-end">
        <Button type="submit" size="sm">
          Tag Tally Invoice
        </Button>
      </div>}
    </form>
  );
}
