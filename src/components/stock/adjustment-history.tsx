"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, formatStockAdjustmentId } from "@/lib/format";
import { useCrmStore } from "@/lib/crm-store";
import { EMPTY_TABLE_CELL_CLASS } from "@/lib/status-styles";

export function AdjustmentHistory({ selectedId, search }: { selectedId?: string; search: string }) {
  const router = useRouter();
  const { reconciliations } = useCrmStore();

  const query = search.trim().toLowerCase();
  const records = query ? reconciliations.filter((record) =>
    [
      record.id,
      formatStockAdjustmentId(record.id),
      record.date,
      formatDate(record.date),
      record.createdBy,
      record.status,
    ].some((value) => value.toLowerCase().includes(query))
  ) : reconciliations;

  return (
    <div className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="sr-only">
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-24">ID</TableHead>
              <TableHead className="w-28">Date</TableHead>
              <TableHead className="w-28">Created By</TableHead>
              <TableHead className="w-24">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={4} className={EMPTY_TABLE_CELL_CLASS}>
                  No stock adjustments found.
                </TableCell>
              </TableRow>
            ) : (
              records.map((record) => {
                const id = formatStockAdjustmentId(record.id);
                const href = `/dashboard/stock/inventory?tab=adjustments&adjustment=${encodeURIComponent(id)}`;
                return (
                  <TableRow
                    key={record.id}
                    data-state={selectedId === record.id ? "selected" : undefined}
                    className="cursor-pointer border-border/60"
                    onClick={(event) => {
                      if (!(event.target instanceof Element) || event.target.closest("a")) return;
                      router.push(href);
                    }}
                  >
                    <TableCell className="font-mono text-xs font-medium">
                      <Link className="underline-offset-4 hover:underline" href={href} aria-current={selectedId === record.id ? "true" : undefined}>
                        {id}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatDate(record.date)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{record.createdBy}</TableCell>
                    <TableCell><StatusBadge status={record.status} /></TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
