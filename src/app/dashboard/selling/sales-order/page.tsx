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

export default function SalesOrderListPage() {
  const router = useRouter();
  const { salesOrders } = useCrmStore();
  const [search, setSearch] = React.useState("");
  const [selected, setSelected] = React.useState<string[]>([]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return salesOrders;
    return salesOrders.filter((so) =>
      [so.id, so.quotationId || "—", so.partyName, so.salesExecutive, so.status]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [salesOrders, search]);

  return (
    <div className="space-y-4">
      <ListSearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search sales orders..."
        className="max-w-sm"
      />

      <div className={`overflow-x-auto ${GLASS_TABLE_SHELL_CLASS}`}>
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    filtered.length > 0 && selected.length === filtered.length
                  }
                  onCheckedChange={(checked) =>
                    setSelected(
                      checked === true ? filtered.map((s) => s.id) : []
                    )
                  }
                />
              </TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Party Name</TableHead>
              <TableHead>Sales Executive</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className={EMPTY_TABLE_CELL_CLASS}>
                  No sales orders found.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((so) => (
                <TableRow
                  key={so.id}
                  onClick={() =>
                    router.push(`/dashboard/selling/sales-order/${so.id}`)
                  }
                  className="cursor-pointer border-border/60"
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.includes(so.id)}
                      onCheckedChange={(checked) =>
                        setSelected((prev) =>
                          checked === true
                            ? [...prev, so.id]
                            : prev.filter((id) => id !== so.id)
                        )
                      }
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {so.id}
                  </TableCell>
                  <TableCell className="font-medium">{so.partyName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {so.salesExecutive}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(so.date)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={so.status} />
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