"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";
import { getFinalOrderTotals, type FinalOrderLineItem } from "@/lib/sales-lifecycle-engine";
import { SLIP_DIALOG_FRAME_CLASSES } from "./slip-creation-dialog";

export function BillingReviewDialog({ review, disabled, backToAllocation, lockServiceAmounts, onClose, onAmountChange, onConfirm }: {
  review: {
    lines: FinalOrderLineItem[];
    slipIds: string[];
    amounts: Record<string, string>;
    notice?: string;
  } | null;
  disabled: boolean;
  backToAllocation: boolean;
  lockServiceAmounts: boolean;
  onClose: () => void;
  onAmountChange: (itemId: string, value: string) => void;
  onConfirm: (amounts: Record<string, number>) => void;
}) {
  const rows = (review?.lines ?? []).map((line) => {
    const editableAmount = Boolean(line.nonStock) && !lockServiceAmounts;
    const rawAmount = review?.amounts[line.itemId] ?? "";
    const amount = editableAmount ? Number(rawAmount) : line.rate;
    const invalid = editableAmount && (!rawAmount.trim() || !Number.isFinite(amount) ||
      amount < 0 || amount > line.rate || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7);
    return { line, rawAmount, rate: amount, invalid, editableAmount };
  });
  const valid = rows.length > 0 && !rows.some((row) => row.invalid);
  const amounts = Object.fromEntries(rows.filter(({ line }) => line.nonStock).map(({ line, rate }) => [line.itemId, rate]));
  const totals = valid ? getFinalOrderTotals(rows.map(({ line, rate }) => ({ ...line, rate }))) : null;

  return (
    <Dialog open={Boolean(review)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className={SLIP_DIALOG_FRAME_CLASSES}>
        <DialogHeader className="pr-8">
          <DialogTitle>Review Billing</DialogTitle>
          <DialogDescription>
            One Draft Final Order will be created for the lines below.
            {review?.slipIds.length ? ` Selected slips: ${review.slipIds.join(", ")}.` : ""}
          </DialogDescription>
        </DialogHeader>
        {review?.notice && <p role="status" className="text-sm text-muted-foreground">{review.notice}</p>}
        <div className="max-h-[50dvh] overflow-auto rounded-md border border-border/60">
          <Table aria-label="Items to bill">
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">To bill</TableHead>
                <TableHead className="text-right">Unit rate</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ line, rawAmount, rate, invalid, editableAmount }, index) => {
                const name = line.itemName ?? line.itemId;
                const sourceSlip = line.dcId ?? line.sampleId;
                const source = sourceSlip ?? (line.nonStock ? "Service" : backToAllocation ? "New REG" : "Unissued stock");
                return (
                  <TableRow key={`${line.itemId}-${line.dcId ?? line.sampleId ?? "direct"}-${index}`}>
                    <TableCell className="whitespace-normal font-medium">{name}</TableCell>
                    <TableCell>{source}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {line.nonStock ? "—" : `${line.qty.toLocaleString("en-IN", { maximumFractionDigits: 10 })}${line.uom ? ` ${line.uom}` : ""}`}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{line.nonStock ? "—" : formatCurrency(rate)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {editableAmount ? (
                        <div className="ml-auto w-32">
                          <Input type="number" min={0} max={line.rate} step="0.01"
                            aria-label={`Billing amount for ${name}`}
                            aria-invalid={invalid}
                            value={rawAmount}
                            onChange={(event) => onAmountChange(line.itemId, event.currentTarget.value)}
                            className="text-right" />
                          <p className="mt-1 whitespace-normal text-xs text-muted-foreground">Up to {formatCurrency(line.rate)}</p>
                        </div>
                      ) : formatCurrency(line.qty * rate)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-right text-sm tabular-nums">
          <dt className="text-muted-foreground">Subtotal (excl. GST)</dt>
          <dd>{totals ? formatCurrency(totals.totalExGst) : "—"}</dd>
          <dt className="font-semibold">Total (incl. GST)</dt>
          <dd className="font-semibold">{totals ? formatCurrency(totals.totalAmount) : "—"}</dd>
        </dl>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={onClose}>{backToAllocation ? "Back to New REG" : "Cancel"}</Button>
          <Button variant="saveSubmit" type="button" disabled={disabled || !valid} onClick={() => onConfirm(amounts)}>
            Create Draft Final Order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
