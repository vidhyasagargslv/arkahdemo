"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { ListSearchInput } from "@/components/ui/list-search-input";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { useCrmStore } from "@/lib/crm-store";
import {
  EMPTY_TABLE_CELL_CLASS,
  GLASS_TABLE_SHELL_CLASS,
} from "@/lib/status-styles";

export default function FinalOrderListPage() {
  const router = useRouter();
  const { finalOrders } = useCrmStore();
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<string[]>([]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return finalOrders;
    return finalOrders.filter((fo) =>
      [
        fo.id,
        fo.salesOrderId,
        fo.tallyInvoiceId ?? "",
        fo.status,
        fo.partyName,
        fo.salesExecutive,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [finalOrders, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ListSearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search final orders..."
        />
        {selected.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {selected.length} selected
          </span>
        )}
      </div>

      <div className={GLASS_TABLE_SHELL_CLASS}>
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    filtered.length > 0 && selected.length === filtered.length
                  }
                  onCheckedChange={(checked) =>
                    setSelected(checked ? filtered.map((f) => f.id) : [])
                  }
                  aria-label="Select all final orders"
                />
              </TableHead>
              <TableHead className="w-28">ID</TableHead>
              <TableHead className="w-28">Sales Order</TableHead>
              <TableHead className="w-40">Tally Invoice ID</TableHead>
              <TableHead>Party Name</TableHead>
              <TableHead>Sales Executive</TableHead>
              <TableHead className="w-32">Date</TableHead>
              <TableHead className="w-28">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className={EMPTY_TABLE_CELL_CLASS}>
                  No final orders found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((fo) => (
                <TableRow
                  key={fo.id}
                  onClick={() =>
                    router.push(`/dashboard/selling/final-order/${fo.id}`)
                  }
                  className="cursor-pointer border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.includes(fo.id)}
                      onCheckedChange={(checked) =>
                        setSelected((prev) =>
                          checked
                            ? [...prev, fo.id]
                            : prev.filter((id) => id !== fo.id)
                        )
                      }
                      aria-label={`Select ${fo.id}`}
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs font-medium">
                    {fo.id}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {fo.salesOrderId}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {fo.tallyInvoiceId ? (
                      <span className="font-medium text-foreground">
                        {fo.tallyInvoiceId}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="font-medium">{fo.partyName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {fo.salesExecutive}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular-nums">
                    {formatDate(fo.date)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={fo.status} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}