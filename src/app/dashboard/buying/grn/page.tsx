"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";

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
import { EMPTY_TABLE_CELL_CLASS } from "@/lib/status-styles";

export default function GrnListPage() {
  const router = useRouter();
  const { grns } = useCrmStore();
  const [search, setSearch] = React.useState("");

  const filteredGrns = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return grns;
    return grns.filter((g) =>
      [g.id, g.date, g.supplier, g.invoiceNo, g.status]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [grns, search]);

  return (
    <>
      <div className="w-full space-y-5 lg:pr-56">
        <ListSearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search GRN..."
        />

        <div className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-24">GRN ID</TableHead>
                  <TableHead className="w-28">Date</TableHead>
                  <TableHead className="min-w-[180px]">Supplier</TableHead>
                  <TableHead className="w-32">Supplier Invoice No.</TableHead>
                  <TableHead className="w-20 text-center">Items</TableHead>
                  <TableHead className="w-24 text-right">Total Qty</TableHead>
                  <TableHead className="w-28">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredGrns.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={7} className={EMPTY_TABLE_CELL_CLASS}>
                      No Goods Receipt Notes found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredGrns.map((grn) => {
                    const totalQty = grn.items.reduce(
                      (sum, it) => sum + it.warehouseQty + it.storeQty,
                      0
                    );
                    return (
                      <TableRow
                        key={grn.id}
                        onClick={() =>
                          router.push(`/dashboard/buying/grn/${grn.id}`)
                        }
                        className="cursor-pointer border-border/60 hover:bg-foreground/[0.02] dark:hover:bg-white/[0.02]"
                      >
                        <TableCell className="font-mono text-xs font-medium">
                          {grn.id}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(grn.date)}
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {grn.supplier || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {grn.invoiceNo || "—"}
                        </TableCell>
                        <TableCell className="text-center text-xs tabular-nums">
                          {grn.items.length}
                        </TableCell>
                        <TableCell className="text-right text-xs font-semibold tabular-nums">
                          {totalQty}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={grn.status} />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <aside className="fixed right-6 top-20 z-20 hidden w-48 border-l border-border/60 pl-4 sm:right-8 sm:top-24 lg:block">
        <h2 className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Quick Links
        </h2>
        <nav className="flex flex-col gap-0.5">
          <Link
            href="/dashboard/buying/purchase-list"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Purchase List</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/purchase-order"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Purchase Order</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/buying/supplier"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Supplier</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
          <Link
            href="/dashboard/stock/inventory"
            className="flex items-center justify-between rounded-md px-2.5 py-1 text-sm text-foreground/80 transition-colors hover:bg-foreground/10 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white"
          >
            <span>Inventory</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </Link>
        </nav>
      </aside>
    </>
  );
}
