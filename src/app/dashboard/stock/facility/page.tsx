"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ListSearchInput } from "@/components/ui/list-search-input";
import { useCrmStore } from "@/lib/crm-store";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GLASS_TABLE_SHELL_CLASS } from "@/lib/status-styles";

export default function FacilityPage() {
  const router = useRouter();
  const { facilities } = useCrmStore();
  const [search, setSearch] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const records = Object.values(facilities);
    if (!q) return records;
    return records.filter((f) =>
      [f.id, f.name, f.address].join(" ").toLowerCase().includes(q)
    );
  }, [facilities, search]);

  return (
    <div className="space-y-4">
      <ListSearchInput
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search facilities..."
        className="max-w-sm"
      />

      <div className={`overflow-x-auto ${GLASS_TABLE_SHELL_CLASS}`}>
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 hover:bg-transparent">
              <TableHead className="w-28">ID</TableHead>
              <TableHead className="w-48">Facility Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Address</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((fac) => (
              <TableRow
                key={fac.id}
                onClick={() =>
                  router.push(`/dashboard/stock/facility/${fac.id}`)
                }
                className="cursor-pointer border-border/60"
              >
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {fac.id}
                </TableCell>
                <TableCell className="font-medium">{fac.name}</TableCell>
                <TableCell>{fac.id}</TableCell>
                <TableCell
                  className="max-w-md truncate text-muted-foreground"
                  title={fac.address}
                >
                  {fac.address}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
