"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdjustmentHistory } from "@/components/stock/adjustment-history";
import { ReconciliationForm } from "@/components/stock/reconciliation-form";
import { ListSearchInput } from "@/components/ui/list-search-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Link from "next/link";
import { formatStockAdjustmentId } from "@/lib/format";
import { useCrmStore } from "@/lib/crm-store";

export default function InventoryPage() {
  return (
    <React.Suspense>
      <InventoryContent />
    </React.Suspense>
  );
}

function InventoryContent() {
  const router = useRouter();
  const params = useSearchParams();
  const adjustmentId = params.get("adjustment");
  const tab = adjustmentId || params.get("tab") === "adjustments" ? "adjustments" : "stock";
  const { hydrated, reconciliations } = useCrmStore();
  const adjustment = reconciliations.find((record) =>
    record.id === adjustmentId || formatStockAdjustmentId(record.id) === adjustmentId
  );
  const { facilities, stockItems: items, warehouseStockByItem, storeStockByItem } = useCrmStore();
  const [search, setSearch] = React.useState("");
  const [adjustmentSearch, setAdjustmentSearch] = React.useState("");
  const inventoryItems = React.useMemo(
    () => items.filter((item) => item.maintainStock !== false),
    [items]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inventoryItems;
    return inventoryItems.filter((item) =>
      [item.id, item.itemName, item.itemCode, item.brand, item.uom]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [inventoryItems, search]);

  return (
    <div className="space-y-4">
      <ListSearchInput
        type="search"
        value={tab === "adjustments" ? adjustmentSearch : search}
        onChange={(event) => (tab === "adjustments" ? setAdjustmentSearch : setSearch)(event.target.value)}
        placeholder={tab === "adjustments" ? "Search adjustments..." : "Search inventory..."}
        className="max-w-sm"
      />
      <Tabs value={tab} onValueChange={(value) => router.push(value === "adjustments"
        ? "/dashboard/stock/inventory?tab=adjustments"
        : "/dashboard/stock/inventory")}>
        <TabsList variant="line">
          <TabsTrigger value="stock">List</TabsTrigger>
          <TabsTrigger value="adjustments">Adjustments</TabsTrigger>
        </TabsList>
        {hydrated && adjustmentId && (
          adjustmentId === "new" || adjustment ? (
            <ReconciliationForm
              key={adjustmentId === "new" ? `new:${params.get("draft") ?? ""}` : adjustmentId}
              existingReconciliation={adjustment}
              onSaved={(record) => router.replace(`/dashboard/stock/inventory?tab=${tab}&adjustment=${encodeURIComponent(formatStockAdjustmentId(record.id))}`)}
            />
          ) : <p className="text-sm text-muted-foreground">Stock adjustment not found.</p>
        )}
        <TabsContent value="stock" className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-border/60 bg-background/35 backdrop-blur-md">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 hover:bg-transparent">
                  <TableHead className="w-28">ID</TableHead>
                  <TableHead>Item Name</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>UOM</TableHead>
                  <TableHead className="w-32 text-right"><Link className="hover:underline" href={`/dashboard/stock/facility/${facilities.Warehouse.id}`}>{facilities.Warehouse.name}</Link></TableHead>
                  <TableHead className="w-32 text-right"><Link className="hover:underline" href={`/dashboard/stock/facility/${facilities.Store.id}`}>{facilities.Store.name}</Link></TableHead>
                  <TableHead className="w-32 text-right">Total Qty</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const warehouse = warehouseStockByItem[item.id] ?? 0;
                  const store = storeStockByItem[item.id] ?? 0;
                  const total = warehouse + store;
                  return (
                    <TableRow key={item.id} className="border-border/60">
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.id}
                      </TableCell>
                      <TableCell className="font-medium">{item.itemName}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.brand}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {item.uom}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {warehouse}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {store}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {total}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="adjustments">
          <AdjustmentHistory selectedId={adjustment?.id} search={adjustmentSearch} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
