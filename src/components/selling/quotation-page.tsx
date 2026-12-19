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

export function QuotationPage() {
  const router = useRouter();
  const { quotations } = useCrmStore();
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredQuotations = React.useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return quotations;

    return quotations.filter((q) => {
      const searchable = [
        q.id,
        q.enquiryId,
        q.partyName,
        q.salesExecutive,
        q.date,
        q.status,
      ]
        .join(" ")
        .toLowerCase();

      return tokens.every((token) => searchable.includes(token));
    });
  }, [quotations, searchQuery]);

  const allSelected =
    filteredQuotations.length > 0 &&
    filteredQuotations.every((q) => selectedIds.includes(q.id));

  function toggleAll(checked: boolean) {
    if (checked) {
      setSelectedIds(filteredQuotations.map((q) => q.id));
    } else {
      setSelectedIds([]);
    }
  }

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((item) => item !== id)
    );
  }

  return (
    <div className="space-y-4">
      <ListSearchInput
        placeholder="Search quotations..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <div className={GLASS_TABLE_SHELL_CLASS}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select all quotations"
                  checked={allSelected}
                  onCheckedChange={(checked) => toggleAll(checked === true)}
                />
              </TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Enquiry</TableHead>
              <TableHead>Party Name</TableHead>
              <TableHead>Sales Executive</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredQuotations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className={EMPTY_TABLE_CELL_CLASS}>
                  No quotations found.
                </TableCell>
              </TableRow>
            ) : (
              filteredQuotations.map((q) => (
                <TableRow
                  key={q.id}
                  onClick={() =>
                    router.push(`/dashboard/selling/quotation/${q.id}`)
                  }
                  className="cursor-pointer"
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      aria-label={`Select ${q.id}`}
                      checked={selectedIds.includes(q.id)}
                      onCheckedChange={(checked) =>
                        toggleRow(q.id, checked === true)
                      }
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {q.id}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {q.enquiryId}
                  </TableCell>
                  <TableCell className="font-medium">{q.partyName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {q.salesExecutive}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(q.date)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={q.status} />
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
