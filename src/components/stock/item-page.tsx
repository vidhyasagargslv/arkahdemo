"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  formatDlpInr,
  PriceListDrawer,
} from "@/components/stock/price-list-drawer";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ListSearchInput } from "@/components/ui/list-search-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCrmStore } from "@/lib/crm-store";
import { EMPTY_TABLE_CELL_CLASS } from "@/lib/status-styles";

export function ItemPage() {
  const router = useRouter();
  const { stockItems: items } = useCrmStore();
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [priceListOpen, setPriceListOpen] = React.useState(false);

  React.useEffect(() => {
    const onOpen = () => setPriceListOpen(true);
    window.addEventListener("open-price-list-drawer", onOpen);
    return () => {
      window.removeEventListener("open-price-list-drawer", onOpen);
    };
  }, []);

  const filteredItems = React.useMemo(() => {
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return items;

    return items.filter((item) => {
      const searchable = [
        item.id,
        item.itemName,
        item.itemCode,
        item.brand,
        item.itemGroup,
        item.uom,
      ]
        .join(" ")
        .toLowerCase();

      return tokens.every((token) => searchable.includes(token));
    });
  }, [items, searchQuery]);

  const allSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedIds.includes(item.id));

  function toggleAll(checked: boolean) {
    if (checked) {
      setSelectedIds(filteredItems.map((item) => item.id));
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
        placeholder="Search items..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <div className="rounded-lg border border-border/60 bg-background/35 backdrop-blur-md">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select all items"
                  checked={allSelected}
                  onCheckedChange={(checked) => toggleAll(checked === true)}
                />
              </TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Item Name</TableHead>
              <TableHead>Item Code</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead>Group Classification</TableHead>
              <TableHead>UOM</TableHead>
              <TableHead>Maintain Stock</TableHead>
              <TableHead className="text-right">DLP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className={EMPTY_TABLE_CELL_CLASS}>
                  No items found.
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => (
                <TableRow
                  key={item.id}
                  onClick={() => router.push(`/dashboard/stock/item/${item.id}`)}
                  className="cursor-pointer"
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      aria-label={`Select ${item.itemName}`}
                      checked={selectedIds.includes(item.id)}
                      onCheckedChange={(checked) =>
                        toggleRow(item.id, checked === true)
                      }
                    />
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {item.id}
                  </TableCell>
                  <TableCell className="font-medium">{item.itemName}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {item.itemCode}
                  </TableCell>
                  <TableCell>{item.brand}</TableCell>
                  <TableCell>{item.itemGroup}</TableCell>
                  <TableCell>{item.maintainStock === false ? "—" : item.uom}</TableCell>
                  <TableCell>{item.maintainStock === false ? "No" : "Yes"}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatDlpInr(item.dlp)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <PriceListDrawer
        open={priceListOpen}
        onOpenChange={setPriceListOpen}
        mode="manage"
      />
    </div>
  );
}
