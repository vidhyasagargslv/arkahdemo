"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import { useCrmStore } from "@/lib/crm-store";
import {
  EMPTY_TABLE_CELL_CLASS,
  GLASS_TABLE_SHELL_CLASS,
} from "@/lib/status-styles";


export default function MockItemsPage() {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const { mockItems } = useCrmStore();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mockItems;
    return mockItems.filter((item) =>
      [item.id, item.itemName, item.itemCode, item.brand, item.itemGroup, item.uom]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [mockItems, search]);

  return (
    <div className="space-y-4">
      <ListSearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search mock items..."
        className="max-w-sm"
      />

      <div className={`overflow-x-auto ${GLASS_TABLE_SHELL_CLASS}`}>
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead>ID</TableHead>
              <TableHead>Item Name</TableHead>
              <TableHead>Item Code</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead>Group Classification</TableHead>
              <TableHead>UOM</TableHead>
              <TableHead>Maintain Stock</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className={EMPTY_TABLE_CELL_CLASS}>
                  No mock items yet. Click &quot;New Mock Item&quot; to add one.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((item) => (
                <TableRow
                  key={item.id}
                  onClick={() =>
                    router.push(`/dashboard/stock/mock-items/${item.id}`)
                  }
                  className="cursor-pointer border-border/60"
                >
                  <TableCell className="font-mono text-xs">{item.id}</TableCell>
                  <TableCell className="font-medium">{item.itemName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.itemCode || "—"}
                  </TableCell>
                  <TableCell>{item.brand ?? "—"}</TableCell>
                  <TableCell>{item.itemGroup ?? "—"}</TableCell>
                  <TableCell>{item.maintainStock === false ? "—" : item.uom}</TableCell>
                  <TableCell>{item.maintainStock === false ? "No" : "Yes"}</TableCell>
                  <TableCell>
                    <StatusBadge status={item.status ?? "Open"} />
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
