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

export function EnquiryPage() {
  const router = useRouter();
  const { enquiries } = useCrmStore();
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredEnquiries = React.useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return enquiries;

    return enquiries.filter((enq) => {
      const searchable = [
        enq.id,
        enq.partyName,
        enq.type,
        enq.salesExecutive,
        enq.date,
        enq.status,
      ]
        .join(" ")
        .toLowerCase();

      return tokens.every((token) => searchable.includes(token));
    });
  }, [enquiries, searchQuery]);

  const allSelected =
    filteredEnquiries.length > 0 &&
    filteredEnquiries.every((e) => selectedIds.includes(e.id));

  function toggleAll(checked: boolean) {
    if (checked) {
      setSelectedIds(filteredEnquiries.map((e) => e.id));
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
        placeholder="Search enquiries..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <div className={GLASS_TABLE_SHELL_CLASS}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select all enquiries"
                  checked={allSelected}
                  onCheckedChange={(checked) => toggleAll(checked === true)}
                />
              </TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Party Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Sales Executive</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEnquiries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className={EMPTY_TABLE_CELL_CLASS}>
                  No enquiries found.
                </TableCell>
              </TableRow>
            ) : (
              filteredEnquiries.map((enq) => (
                <TableRow
                  key={enq.id}
                  onClick={() => router.push(`/dashboard/crm/enquiry/${enq.id}`)}
                  className="cursor-pointer"
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      aria-label={`Select ${enq.id}`}
                      checked={selectedIds.includes(enq.id)}
                      onCheckedChange={(checked) =>
                        toggleRow(enq.id, checked === true)
                      }
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {enq.id}
                  </TableCell>
                  <TableCell className="font-medium">{enq.partyName}</TableCell>
                  <TableCell>{enq.type}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {enq.salesExecutive}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(enq.date)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={enq.status} />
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
