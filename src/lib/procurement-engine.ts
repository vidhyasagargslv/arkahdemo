import type { InventoryFacilities } from "./inventory-facilities";
import { DOCUMENT_ID_PREFIXES, formatStockAdjustmentId, nextDocumentId } from "./format";

export interface ProcurementSalesOrderItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  orderedQty: number;
  deliveredQty: number;
  accessoryQty?: number;
}

export interface ProcurementSalesOrder {
  id: string;
  customerExecutive: string;
  status: "Draft" | "Confirmed" | "Submitted" | "Cancelled";
  items: ProcurementSalesOrderItem[];
}

export interface ProcurementEditableRow {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom?: string;
  outstandingSoQty: number;
  availableStock: number;
  requiredQty: number;
  orderQty: string;
  orderQtyManuallyEdited?: boolean;
  supplier: string;
  plant: string;
  createdBy: string;
  customerExecutive: string;
  salesOrders?: { id: string; customerExecutive: string }[];
  sourceType: "Sales Order" | "Manual";
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementSubmittedItem {
  id: string;
  batchId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom?: string;
  requiredQty: number;
  orderQty: string;
  committedQty: number;
  reconciledQty: number;
  cancelledQty?: number;
  supplier: string;
  plant: string;
  createdBy: string;
  salesOrders?: { id: string; customerExecutive: string }[];
  submittedAt: string;
}

export interface ProcurementPoLineItem {
  lineId: string;
  itemId: string;
  itemCode: string;
  supplierItemCode?: string;
  itemName: string;
  uom?: string;
  requiredQty: number;
  orderQty: number;
  rate: number;
  discountPct: number;
  taxPct: number;
  plant: string;
}

export interface PurchaseOrderRemark {
  id: string;
  text: string;
  createdAt: string;
  createdBy: string;
}

export interface ProcurementPurchaseOrder {
  id: string;
  refId: string;
  supplier: string;
  plant: string;
  items: ProcurementPoLineItem[];
  date: string;
  expectedDeliveryDate?: string;
  paymentTerms?: string;
  deliveryAddress?: string;
  notes?: string;
  remarksHistory?: PurchaseOrderRemark[];
  createdBy?: string;
  status: "Draft" | "Submitted" | "Cancelled";
}

export interface ProcurementAllocation {
  id: string;
  submittedItemId: string;
  poId: string;
  poLineId: string;
  allocatedQty: number;
  status: "Active" | "Cancelled";
}

export interface PurchaseQueueRow {
  queueKey: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  plant: string;
  requiredQty: number;
  orderQty: number;
  allocatedQty: number;
  reservedQty: number;
  pendingQty: number;
  submittedItems: {
    id: string;
    batchId: string;
    orderQty: number;
    allocatedQty: number;
    reservedQty: number;
    pendingQty: number;
    salesOrders: { id: string; customerExecutive: string }[];
  }[];
  salesOrders: { id: string; customerExecutive: string }[];
}

export interface GrnLineItem {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  invoiceQty?: number;
  extractedItemCode?: string;
  extractedItemName?: string;
  excluded?: boolean;
  warehouseQty: number;
  storeQty: number;
}

export interface GrnRecord {
  id: string;
  date: string;
  supplier: string;
  invoiceNo: string;
  invoiceDate: string;
  items: GrnLineItem[];
  remarks?: string;
  entryMethod?: "Manual" | "Capture" | "Attach";
  attachmentName?: string;
  createdBy?: string;
  status: "Draft" | "Submitted" | "Cancelled";
  stockApplied: boolean;
}

export type StockLocation = "Warehouse" | "Store";

export interface ReconciliationLineItem {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: "PCS" | "Meter";
  location: StockLocation;
  systemQty: number;
  actualQty: number | null;
  adjustmentQty: number;
  remarks: string;
}

export interface StockReconciliationRecord {
  id: string;
  date: string;
  items: ReconciliationLineItem[];
  createdBy: string;
  status: "Draft" | "Submitted";
  stockApplied: boolean;
}

export type StockLedgerTransactionType =
  | "Stock Reconciliation"
  | "Delivery Challan"
  | "Material Return"
  | "Sales Return"
  | "Sample Issuance"
  | "Sample Return"
  | "Direct Final Order"
  | "GRN"
  | "Replacement"
  | "Defective Return";

export interface StockLedgerEntry {
  id: string;
  date: string;
  transactionType: StockLedgerTransactionType;
  referenceId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  location: StockLocation;
  movementType: "Stock Inward" | "Stock Outward";
  qty: number;
  previousQty: number;
  newQty: number;
  remarks: string;
}

export interface ProcurementState {
  facilities?: InventoryFacilities;
  stockByItem: Record<string, number>;
  warehouseStockByItem?: Record<string, number>;
  storeStockByItem?: Record<string, number>;
  salesOrders: ProcurementSalesOrder[];
  editableRows: ProcurementEditableRow[];
  submittedItems: ProcurementSubmittedItem[];
  purchaseOrders: ProcurementPurchaseOrder[];
  allocations: ProcurementAllocation[];
  grns?: GrnRecord[];
  reconciliations?: StockReconciliationRecord[];
  stockLedger?: StockLedgerEntry[];
  nextBatchSeq: number;
  nextPoSeq: number;
  nextRowSeq: number;
  nextAllocSeq: number;
  nextGrnSeq?: number;
  nextReconSeq?: number;
  nextLedgerSeq?: number;
}

export interface SkuShortageSnapshot {
  itemId: string;
  totalOutstandingSoQty: number;
  availableStock: number;
  physicalShortage: number;
  activeCommitment: number;
  uncoveredShortage: number;
  contributingSalesOrders: { id: string; customerExecutive: string }[];
  itemCode: string;
  itemName: string;
}

/**
 * Returns active PO allocated quantity for a specific submitted Purchase List item.
 */
export function getSubmittedItemAllocatedQty(
  submittedItemId: string,
  allocations: ProcurementAllocation[],
  purchaseOrders: ProcurementPurchaseOrder[],
  submittedOnly = false
): number {
  return allocations
    .filter((a) => {
      if (a.submittedItemId !== submittedItemId || a.status !== "Active") {
        return false;
      }
      const po = purchaseOrders.find((p) => p.id === a.poId);
      if (!po || po.status === "Cancelled") return false;
      return submittedOnly ? po.status === "Submitted" : true;
    })
    .reduce((sum, a) => sum + a.allocatedQty, 0);
}

/**
 * Returns quantities reserved by active Draft Purchase Orders for a submitted Purchase List item.
 */
export function getSubmittedItemDraftReservedQty(
  submittedItemId: string,
  allocations: ProcurementAllocation[],
  purchaseOrders: ProcurementPurchaseOrder[]
): number {
  return allocations
    .filter((allocation) => {
      if (
        allocation.submittedItemId !== submittedItemId ||
        allocation.status !== "Active"
      ) {
        return false;
      }
      const po = purchaseOrders.find((purchaseOrder) => purchaseOrder.id === allocation.poId);
      return po?.status === "Draft";
    })
    .reduce((sum, allocation) => sum + allocation.allocatedQty, 0);
}

/**
 * Returns pending PO allocation quantity for a submitted Purchase List item:
 * Pending Qty = Order Qty - Active PO Allocated Qty - Cancelled Qty.
 */
export function getSubmittedItemPendingQty(
  item: ProcurementSubmittedItem,
  allocations: ProcurementAllocation[],
  purchaseOrders: ProcurementPurchaseOrder[]
): number {
  const orderNum = Number(item.orderQty) || 0;
  const allocated = getSubmittedItemAllocatedQty(
    item.id,
    allocations,
    purchaseOrders
  );
  const cancelled = item.cancelledQty ?? 0;
  return Math.max(0, orderNum - allocated - cancelled);
}

/**
 * Returns drill-down allocation details for a submitted Purchase List item.
 */
export function getSubmittedItemAllocationDetails(
  submittedItemId: string,
  allocations: ProcurementAllocation[],
  purchaseOrders: ProcurementPurchaseOrder[]
): {
  poId: string;
  supplier: string;
  allocatedQty: number;
  poStatus: ProcurementPurchaseOrder["status"];
}[] {
  const byPo = new Map<
    string,
    {
      poId: string;
      supplier: string;
      allocatedQty: number;
      poStatus: ProcurementPurchaseOrder["status"];
    }
  >();

  for (const alloc of allocations) {
    if (alloc.submittedItemId !== submittedItemId || alloc.status !== "Active") {
      continue;
    }
    const po = purchaseOrders.find((p) => p.id === alloc.poId);
    if (!po || po.status === "Cancelled") continue;
    const existing = byPo.get(po.id);
    if (existing) {
      existing.allocatedQty += alloc.allocatedQty;
    } else {
      byPo.set(po.id, {
        poId: po.id,
        supplier: po.supplier,
        allocatedQty: alloc.allocatedQty,
        poStatus: po.status,
      });
    }
  }

  return Array.from(byPo.values());
}

export type SubmittedItemStatus =
  | "Pending"
  | "Partially Allocated"
  | "Under Allocated"
  | "Fully Allocated"
  | "Cancelled";

/**
 * Derives PO allocation status for a Submitted Purchase List row:
 * - Pending: No PO created yet (In Purchase Queue: Yes).
 * - Partially Allocated: Some quantity converted into PO; remaining quantity is pending (In Purchase Queue: Yes).
 * - Under Allocated: Some quantity converted into PO; remaining quantity is cancelled (In Purchase Queue: No).
 * - Fully Allocated: Entire planned quantity converted into PO (In Purchase Queue: No).
 * - Cancelled: Entire planned quantity cancelled (In Purchase Queue: No).
 */
export function deriveSubmittedItemStatus(
  item: ProcurementSubmittedItem,
  purchaseOrders: ProcurementPurchaseOrder[],
  allocations: ProcurementAllocation[] = []
): SubmittedItemStatus {
  const orderNum = Number(item.orderQty) || 0;
  const submittedAllocated = getSubmittedItemAllocatedQty(
    item.id,
    allocations,
    purchaseOrders,
    true
  );
  const totalAllocated = getSubmittedItemAllocatedQty(
    item.id,
    allocations,
    purchaseOrders,
    false
  );
  const cancelled = item.cancelledQty ?? 0;
  const pending = Math.max(0, orderNum - submittedAllocated - cancelled);

  if (submittedAllocated <= 0) {
    return totalAllocated <= 0 && cancelled >= orderNum && orderNum > 0
      ? "Cancelled"
      : "Pending";
  }
  if (pending > 0) {
    return "Partially Allocated";
  }
  if (cancelled > 0) {
    return "Under Allocated";
  }
  return "Fully Allocated";
}

/**
 * Computes active (unreconciled) procurement commitment for a submitted item.
 * Includes both unallocated Purchase Queue commitments and active PO allocations,
 * minus cancelled and GRN-reconciled quantities.
 */
export function getActiveCommitmentForSubmittedItem(
  item: ProcurementSubmittedItem,
  purchaseOrders: ProcurementPurchaseOrder[],
  allocations: ProcurementAllocation[] = []
): number {
  const orderNum = Number(item.orderQty) || 0;
  const allocated = getSubmittedItemAllocatedQty(
    item.id,
    allocations,
    purchaseOrders
  );
  const effectiveOrder = Math.max(0, orderNum - (item.cancelledQty ?? 0));
  const effectiveCommitment = Math.max(effectiveOrder, allocated);
  return Math.max(0, effectiveCommitment - item.reconciledQty);
}

/**
 * Consolidates submitted Purchase List items with pendingQty > 0 into the Purchase Queue
 * grouped by (itemId || itemName, uom, plant) so incompatible UOMs/plants never merge.
 */
export function buildPurchaseQueue(state: ProcurementState): PurchaseQueueRow[] {
  const groups = new Map<string, PurchaseQueueRow>();

  for (const sub of state.submittedItems) {
    const orderQty = Number(sub.orderQty) || 0;
    const allocatedQty = getSubmittedItemAllocatedQty(
      sub.id,
      state.allocations,
      state.purchaseOrders,
      true
    );
    const reservedQty = getSubmittedItemDraftReservedQty(
      sub.id,
      state.allocations,
      state.purchaseOrders
    );
    const pendingQty = getSubmittedItemPendingQty(
      sub,
      state.allocations,
      state.purchaseOrders
    );
    if (pendingQty <= 0) continue;

    const uom = sub.uom ?? "PCS";
    const plant = sub.plant || "—";
    const key = `${sub.itemId || sub.itemName}::${uom}::${plant}`;

    const existing = groups.get(key);
    const soRefs = sub.salesOrders ?? [];
    if (!existing) {
      groups.set(key, {
        queueKey: key,
        itemId: sub.itemId,
        itemCode: sub.itemCode,
        itemName: sub.itemName,
        uom,
        plant,
        requiredQty: sub.requiredQty,
        orderQty,
        allocatedQty,
        reservedQty,
        pendingQty,
        submittedItems: [
          {
            id: sub.id,
            batchId: sub.batchId,
            orderQty,
            allocatedQty,
            reservedQty,
            pendingQty,
            salesOrders: soRefs,
          },
        ],
        salesOrders: [...soRefs],
      });
    } else {
      existing.requiredQty += sub.requiredQty;
      existing.orderQty += orderQty;
      existing.allocatedQty += allocatedQty;
      existing.reservedQty += reservedQty;
      existing.pendingQty += pendingQty;
      existing.submittedItems.push({
        id: sub.id,
        batchId: sub.batchId,
        orderQty,
        allocatedQty,
        reservedQty,
        pendingQty,
        salesOrders: soRefs,
      });
      for (const so of soRefs) {
        if (!existing.salesOrders.some((x) => x.id === so.id)) {
          existing.salesOrders.push(so);
        }
      }
    }
  }

  return Array.from(groups.values());
}

/**
 * Computes consolidated SKU-level demand, physical shortage, active commitment,
 * and uncovered shortage across all Confirmed Sales Orders.
 */
export function calculateSkuShortage(
  state: ProcurementState,
  itemId: string
): SkuShortageSnapshot {
  let totalOutstandingSoQty = 0;
  const contributingSalesOrders: { id: string; customerExecutive: string }[] = [];
  let itemCode = "";
  let itemName = "";

  for (const so of state.salesOrders) {
    if (so.status !== "Confirmed") continue;
    for (const line of so.items) {
      if (line.itemId !== itemId) continue;
      if (!itemCode) itemCode = line.itemCode;
      if (!itemName) itemName = line.itemName;
      const outstanding = Math.max(0, line.orderedQty - line.deliveredQty) + (line.accessoryQty ?? 0);
      if (outstanding > 0) {
        totalOutstandingSoQty += outstanding;
        contributingSalesOrders.push({
          id: so.id,
          customerExecutive: so.customerExecutive,
        });
      }
    }
  }

  const availableStock = Math.max(0, state.stockByItem[itemId] ?? 0);
  const physicalShortage = Math.max(0, totalOutstandingSoQty - availableStock);

  const activeCommitment = state.submittedItems
    .filter((sub) => sub.itemId === itemId)
    .reduce(
      (sum, sub) =>
        sum +
        getActiveCommitmentForSubmittedItem(
          sub,
          state.purchaseOrders,
          state.allocations
        ),
      0
    );

  const uncoveredShortage = Math.max(0, physicalShortage - activeCommitment);

  return {
    itemId,
    totalOutstandingSoQty,
    availableStock,
    physicalShortage,
    activeCommitment,
    uncoveredShortage,
    contributingSalesOrders,
    itemCode,
    itemName,
  };
}

/**
 * Idempotently reconciles the editable Purchase List against current consolidated
 * SKU demand, stock, and active submitted commitments.
 */
export function reconcilePurchaseList(
  state: ProcurementState,
  nowLabel = "03 Dec 2026, 06:30 AM"
): ProcurementState {
  const allItemIds = new Set<string>();
  for (const so of state.salesOrders) {
    if (so.status === "Confirmed") {
      for (const line of so.items) {
        if (line.itemId) allItemIds.add(line.itemId);
      }
    }
  }
  for (const row of state.editableRows) {
    if (row.itemId) allItemIds.add(row.itemId);
  }

  let nextRowSeq = state.nextRowSeq;
  const updatedEditable: ProcurementEditableRow[] = [];
  const handledSoItemIds = new Set<string>();

  for (const row of state.editableRows) {
    if (row.sourceType === "Manual") {
      if (!row.itemId) {
        updatedEditable.push(row);
        continue;
      }
      const snap = calculateSkuShortage(state, row.itemId);
      updatedEditable.push({
        ...row,
        outstandingSoQty: snap.totalOutstandingSoQty,
        availableStock: snap.availableStock,
        requiredQty: snap.uncoveredShortage,
      });
      continue;
    }

    handledSoItemIds.add(row.itemId);
    const snap = calculateSkuShortage(state, row.itemId);
    if (snap.uncoveredShortage <= 0) {
      continue;
    }

    const nextOrderQty = row.orderQtyManuallyEdited
      ? row.orderQty
      : String(snap.uncoveredShortage);

    updatedEditable.push({
      ...row,
      outstandingSoQty: snap.totalOutstandingSoQty,
      availableStock: snap.availableStock,
      requiredQty: snap.uncoveredShortage,
      orderQty: nextOrderQty,
      customerExecutive:
        snap.contributingSalesOrders[0]?.customerExecutive ?? row.customerExecutive,
      salesOrders: snap.contributingSalesOrders,
      updatedAt: nowLabel,
    });
  }

  for (const itemId of allItemIds) {
    if (handledSoItemIds.has(itemId)) continue;
    const snap = calculateSkuShortage(state, itemId);
    if (snap.uncoveredShortage <= 0) continue;

    const id = `PL-${String(nextRowSeq).padStart(3, "0")}`;
    nextRowSeq += 1;
    updatedEditable.push({
      id,
      itemId,
      itemCode: snap.itemCode || "—",
      itemName: snap.itemName,
      uom: "PCS",
      outstandingSoQty: snap.totalOutstandingSoQty,
      availableStock: snap.availableStock,
      requiredQty: snap.uncoveredShortage,
      orderQty: String(snap.uncoveredShortage),
      supplier: "",
      plant: "",
      createdBy: "Sales Order",
      customerExecutive:
        snap.contributingSalesOrders[0]?.customerExecutive ?? "—",
      salesOrders: snap.contributingSalesOrders,
      sourceType: "Sales Order",
      createdAt: nowLabel,
      updatedAt: nowLabel,
    });
  }

  return {
    ...state,
    editableRows: updatedEditable,
    nextRowSeq,
  };
}

export function applySalesOrderChange(
  state: ProcurementState,
  salesOrder: ProcurementSalesOrder,
  nowLabel?: string
): ProcurementState {
  const exists = state.salesOrders.some((so) => so.id === salesOrder.id);
  const nextSalesOrders = exists
    ? state.salesOrders.map((so) => (so.id === salesOrder.id ? salesOrder : so))
    : [...state.salesOrders, salesOrder];

  return reconcilePurchaseList(
    { ...state, salesOrders: nextSalesOrders },
    nowLabel
  );
}

export function applyDcIssuance(
  state: ProcurementState,
  salesOrderId: string,
  itemId: string,
  issueQty: number,
  nowLabel?: string,
  skipStockUpdate: boolean = false
): ProcurementState {
  if (issueQty <= 0) return state;
  const currentStock = state.stockByItem[itemId] ?? 0;
  const nextStock = skipStockUpdate
    ? currentStock
    : Math.max(0, currentStock - issueQty);

  const nextSalesOrders = state.salesOrders.map((so) => {
    if (so.id !== salesOrderId) return so;
    return {
      ...so,
      items: so.items.map((it) =>
        it.itemId === itemId
          ? {
              ...it,
              deliveredQty: Math.min(it.orderedQty, it.deliveredQty + issueQty),
            }
          : it
      ),
    };
  });

  return reconcilePurchaseList(
    {
      ...state,
      stockByItem: { ...state.stockByItem, [itemId]: nextStock },
      salesOrders: nextSalesOrders,
    },
    nowLabel
  );
}

export function applyDcReturn(
  state: ProcurementState,
  salesOrderId: string,
  itemId: string,
  returnQty: number,
  nowLabel?: string,
  skipStockUpdate: boolean = false
): ProcurementState {
  if (returnQty <= 0) return state;
  const currentStock = state.stockByItem[itemId] ?? 0;
  const nextStock = skipStockUpdate ? currentStock : currentStock + returnQty;

  const nextSalesOrders = state.salesOrders.map((so) => {
    if (so.id !== salesOrderId) return so;
    return {
      ...so,
      items: so.items.map((it) =>
        it.itemId === itemId
          ? { ...it, deliveredQty: Math.max(0, it.deliveredQty - returnQty) }
          : it
      ),
    };
  });

  return reconcilePurchaseList(
    {
      ...state,
      stockByItem: { ...state.stockByItem, [itemId]: nextStock },
      salesOrders: nextSalesOrders,
    },
    nowLabel
  );
}

export function applyDirectInvoiceDelivery(
  state: ProcurementState,
  salesOrderId: string,
  itemId: string,
  qty: number,
  alreadyDeliveredViaDc: boolean,
  nowLabel?: string
): ProcurementState {
  if (alreadyDeliveredViaDc || qty <= 0) {
    return state;
  }
  return applyDcIssuance(state, salesOrderId, itemId, qty, nowLabel);
}

/**
 * Submits selected Purchase List items to the Submitted Purchase List & Purchase Queue.
 * Does NOT generate Draft Purchase Orders automatically.
 */
export function submitPurchaseListSelection(
  state: ProcurementState,
  selectedIds: string[],
  submittedAt: string,
  idempotencyKey?: string
): {
  state: ProcurementState;
  batchId: string | null;
  error?: string;
} {
  if (idempotencyKey) {
    const existingBatch = state.submittedItems.find(
      (s) => s.batchId === idempotencyKey
    );
    if (existingBatch) {
      return { state, batchId: idempotencyKey };
    }
  }

  const selectedRows = state.editableRows.filter((r) =>
    selectedIds.includes(r.id)
  );
  if (selectedRows.length === 0) {
    return {
      state,
      batchId: null,
      error: "Select at least one item before submitting.",
    };
  }

  const hasInvalid = selectedRows.some(
    (r) => !r.itemName.trim() || (Number(r.orderQty) || 0) <= 0
  );
  if (hasInvalid) {
    return {
      state,
      batchId: null,
      error:
        "Please fill all mandatory fields (Item Name and Order Qty) for selected items before submitting.",
    };
  }

  const batchId =
    idempotencyKey ?? `PL-${String(state.nextBatchSeq).padStart(3, "0")}`;

  const newSubmitted: ProcurementSubmittedItem[] = selectedRows.map((r) => {
    const orderNum = Number(r.orderQty) || 0;
    const snap = r.itemId ? calculateSkuShortage(state, r.itemId) : null;
    return {
      id: `${batchId}-${r.id}`,
      batchId,
      itemId: r.itemId,
      itemCode: r.itemCode,
      itemName: r.itemName,
      uom: r.uom ?? "PCS",
      requiredQty: snap ? snap.uncoveredShortage : r.requiredQty,
      orderQty: String(orderNum),
      committedQty: orderNum,
      reconciledQty: 0,
      supplier: "",
      plant: r.plant,
      createdBy: r.createdBy,
      salesOrders: r.salesOrders,
      submittedAt,
    };
  });

  const remainingEditable = state.editableRows.filter(
    (r) => !selectedIds.includes(r.id)
  );

  const nextState = reconcilePurchaseList(
    {
      ...state,
      editableRows: remainingEditable,
      submittedItems: [...state.submittedItems, ...newSubmitted],
      nextBatchSeq: idempotencyKey ? state.nextBatchSeq : state.nextBatchSeq + 1,
    },
    submittedAt
  );

  return { state: nextState, batchId };
}

export interface CreatePoInputLine {
  queueKey: string;
  itemId: string;
  itemCode: string;
  supplierItemCode?: string;
  itemName: string;
  uom?: string;
  plant: string;
  poQty: number;
  rate: number;
  discountPct: number;
  taxPct: number;
}

export interface CreatePoInput {
  supplier: string;
  date: string;
  expectedDeliveryDate?: string;
  paymentTerms?: string;
  deliveryAddress?: string;
  notes?: string;
  createdBy?: string;
  status: "Draft" | "Submitted";
  lines: CreatePoInputLine[];
  idempotencyKey?: string;
}

/**
 * Creates a Draft or Submitted Purchase Order from Purchase Queue items,
 * allocating quantities across contributing Submitted Purchase List items FIFO
 * with concurrency/over-allocation protection and idempotency.
 */
export function createPurchaseOrderFromQueue(
  state: ProcurementState,
  input: CreatePoInput
): {
  state: ProcurementState;
  po: ProcurementPurchaseOrder | null;
  error?: string;
} {
  if (input.idempotencyKey) {
    const existing = state.purchaseOrders.find(
      (p) => p.refId === input.idempotencyKey
    );
    if (existing) {
      return { state, po: existing };
    }
  }

  if (!input.supplier.trim() || input.supplier === "Unassigned Supplier") {
    return { state, po: null, error: "Please select a Supplier." };
  }
  if (!input.date.trim()) {
    return { state, po: null, error: "Please select a PO Date." };
  }
  const validLines = input.lines.filter((l) => l.poQty > 0);
  if (validLines.length === 0) {
    return {
      state,
      po: null,
      error: "Enter PO Qty > 0 for at least one item.",
    };
  }

  const queue = buildPurchaseQueue(state);
  const poId = nextDocumentId(
    DOCUMENT_ID_PREFIXES.purchaseOrder,
    state.purchaseOrders.map((po) => po.id),
    3,
    state.nextPoSeq
  );
  let nextAllocSeq = state.nextAllocSeq;
  const newAllocations: ProcurementAllocation[] = [];
  const poLines: ProcurementPoLineItem[] = [];
  const batchIds = new Set<string>();

  for (let idx = 0; idx < validLines.length; idx += 1) {
    const line = validLines[idx];
    const qRow = queue.find((q) => q.queueKey === line.queueKey);
    if (!qRow) {
      return {
        state,
        po: null,
        error: `${line.itemName} is no longer pending in the Purchase Queue.`,
      };
    }
    const poLineId = `${poId}-L${idx + 1}`;
    poLines.push({
      lineId: poLineId,
      itemId: line.itemId,
      itemCode: line.itemCode,
      supplierItemCode: line.supplierItemCode,
      itemName: line.itemName,
      uom: line.uom ?? qRow.uom,
      requiredQty: qRow.requiredQty,
      orderQty: line.poQty,
      rate: line.rate,
      discountPct: line.discountPct,
      taxPct: line.taxPct,
      plant: line.plant,
    });

    // Allocate only the outstanding queue demand. Any extra PO quantity stays
    // on the PO line as additional stock purchase without over-allocating demand.
    let remainingToAllocate = Math.min(line.poQty, qRow.pendingQty);
    for (const subRef of qRow.submittedItems) {
      if (remainingToAllocate <= 0) break;
      const take = Math.min(subRef.pendingQty, remainingToAllocate);
      if (take <= 0) continue;
      remainingToAllocate -= take;
      batchIds.add(subRef.batchId);
      newAllocations.push({
        id: `ALLOC-${String(nextAllocSeq).padStart(4, "0")}`,
        submittedItemId: subRef.id,
        poId,
        poLineId,
        allocatedQty: take,
        status: "Active",
      });
      nextAllocSeq += 1;
    }
  }

  const initialRemark = input.notes?.trim();
  const createdBy = input.createdBy ?? "Purchase Manager";
  const newPo: ProcurementPurchaseOrder = {
    id: poId,
    refId:
      input.idempotencyKey ??
      (Array.from(batchIds).join(", ") || poId),
    supplier: input.supplier,
    plant: poLines[0]?.plant || "—",
    items: poLines,
    date: input.date,
    expectedDeliveryDate: input.expectedDeliveryDate,
    paymentTerms: input.paymentTerms,
    deliveryAddress: input.deliveryAddress,
    notes: initialRemark,
    remarksHistory: initialRemark
      ? [
          {
            id: `${poId}-REM-1`,
            text: initialRemark,
            createdAt: input.date,
            createdBy,
          },
        ]
      : [],
    createdBy,
    status: input.status,
  };

  const nextState: ProcurementState = {
    ...state,
    purchaseOrders: [newPo, ...state.purchaseOrders],
    allocations: [...state.allocations, ...newAllocations],
    nextPoSeq: Number(poId.split("-")[1]) + 1,
    nextAllocSeq,
  };

  return { state: nextState, po: newPo };
}

/**
 * Updates or cancels an existing Draft or Submitted Purchase Order:
 * - Submitting an existing Draft does NOT duplicate allocations.
 * - Increasing PO line qty allocates available pending qty; any excess remains
 *   on the PO as additional stock without over-allocating Purchase List demand.
 * - Reducing PO line qty or removing a line releases the difference back to Purchase Queue.
 * - Cancelling a Draft or Issued PO cancels its active allocations, releasing qty back to Purchase Queue.
 */
export function updateOrCancelPurchaseOrder(
  state: ProcurementState,
  poId: string,
  patch: Partial<
    Pick<
      ProcurementPurchaseOrder,
      | "supplier"
      | "date"
      | "expectedDeliveryDate"
      | "paymentTerms"
      | "deliveryAddress"
      | "notes"
      | "plant"
      | "items"
      | "status"
    >
  >,
  nowLabel?: string
): { state: ProcurementState; error?: string } {
  const existingPo = state.purchaseOrders.find((p) => p.id === poId);
  if (!existingPo) return { state, error: "Purchase Order not found." };

  if (patch.status === "Cancelled") {
    if (existingPo.status === "Submitted") {
      return {
        state,
        error: "Submitted Purchase Orders cannot be cancelled.",
      };
    }
    const nextPos = state.purchaseOrders.map((po) =>
      po.id === poId ? { ...po, ...patch, status: "Cancelled" as const } : po
    );
    const nextAllocs = state.allocations.map((a) =>
      a.poId === poId ? { ...a, status: "Cancelled" as const } : a
    );
    return {
      state: reconcilePurchaseList(
        { ...state, purchaseOrders: nextPos, allocations: nextAllocs },
        nowLabel
      ),
    };
  }

  let nextAllocs = [...state.allocations];
  let nextAllocSeq = state.nextAllocSeq;

  if (patch.items) {
    // Release allocations for removed lines
    const incomingLineIds = new Set(patch.items.map((l) => l.lineId));
    nextAllocs = nextAllocs.map((a) =>
      a.poId === poId && !incomingLineIds.has(a.poLineId)
        ? { ...a, status: "Cancelled" as const }
        : a
    );

    for (const nextLine of patch.items) {
      const currentLineAllocs = nextAllocs.filter(
        (a) =>
          a.poId === poId &&
          a.poLineId === nextLine.lineId &&
          a.status === "Active"
      );
      const currentAllocated = currentLineAllocs.reduce(
        (sum, a) => sum + a.allocatedQty,
        0
      );
      const previousOrderQty =
        existingPo.items.find((item) => item.lineId === nextLine.lineId)
          ?.orderQty ?? 0;
      const orderQtyDelta = nextLine.orderQty - previousOrderQty;

      if (orderQtyDelta < 0) {
        const targetAllocated = Math.min(
          currentAllocated,
          Math.max(0, nextLine.orderQty)
        );
        let toRelease = currentAllocated - targetAllocated;
        // Release LIFO from this line's allocations
        for (let i = nextAllocs.length - 1; i >= 0 && toRelease > 0; i -= 1) {
          const a = nextAllocs[i];
          if (
            a.poId === poId &&
            a.poLineId === nextLine.lineId &&
            a.status === "Active"
          ) {
            if (a.allocatedQty <= toRelease) {
              toRelease -= a.allocatedQty;
              nextAllocs[i] = { ...a, status: "Cancelled" };
            } else {
              nextAllocs[i] = { ...a, allocatedQty: a.allocatedQty - toRelease };
              toRelease = 0;
            }
          }
        }
      } else if (orderQtyDelta > 0) {
        // Allocate any matching demand that remains in the Purchase Queue.
        // The part of the PO increase above pending demand is additional stock.
        const tempState: ProcurementState = {
          ...state,
          allocations: nextAllocs,
        };
        const queue = buildPurchaseQueue(tempState);
        const qRow = queue.find(
          (q) =>
            (q.itemId === nextLine.itemId ||
              q.itemName === nextLine.itemName) &&
            q.plant === (nextLine.plant || "—") &&
            q.uom === (nextLine.uom || "PCS")
        );
        const availablePending = qRow?.pendingQty ?? 0;
        let remaining = Math.min(orderQtyDelta, availablePending);
        for (const subRef of qRow?.submittedItems ?? []) {
          if (remaining <= 0) break;
          const take = Math.min(subRef.pendingQty, remaining);
          if (take <= 0) continue;
          remaining -= take;
          nextAllocs.push({
            id: `ALLOC-${String(nextAllocSeq).padStart(4, "0")}`,
            submittedItemId: subRef.id,
            poId,
            poLineId: nextLine.lineId,
            allocatedQty: take,
            status: "Active",
          });
          nextAllocSeq += 1;
        }
      }
    }
  }

  const nextPos = state.purchaseOrders.map((po) =>
    po.id === poId ? { ...po, ...patch } : po
  );

  return {
    state: reconcilePurchaseList(
      {
        ...state,
        purchaseOrders: nextPos,
        allocations: nextAllocs,
        nextAllocSeq,
      },
      nowLabel
    ),
  };
}

/**
 * Records an independent GRN stock inward:
 * - Increases physical available stock by `qty`.
 * - Reconciles active SKU commitments FIFO for shortage calculation without
 *   binding GRN to a specific PO or altering PO allocation status.
 */
export function applyGrnInward(
  state: ProcurementState,
  itemId: string,
  qty: number,
  nowLabel?: string
): ProcurementState {
  if (qty <= 0) return state;

  const currentStock = state.stockByItem[itemId] ?? 0;
  let remainingToReconcile = qty;

  const nextSubmitted = state.submittedItems.map((sub) => {
    if (sub.itemId !== itemId || remainingToReconcile <= 0) return sub;
    const active = getActiveCommitmentForSubmittedItem(
      sub,
      state.purchaseOrders,
      state.allocations
    );
    if (active <= 0) return sub;

    const consume = Math.min(active, remainingToReconcile);
    remainingToReconcile -= consume;
    return {
      ...sub,
      reconciledQty: sub.reconciledQty + consume,
    };
  });

  return reconcilePurchaseList(
    {
      ...state,
      stockByItem: { ...state.stockByItem, [itemId]: currentStock + qty },
      submittedItems: nextSubmitted,
    },
    nowLabel
  );
}

/**
 * Appends a dated follow-up remark to a Purchase Order without overwriting
 * existing remarks.
 */
export function appendPurchaseOrderRemark(
  state: ProcurementState,
  poId: string,
  text: string,
  createdAt: string,
  createdBy = "Purchase Manager"
): { state: ProcurementState; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { state, error: "Please enter a remark." };
  }
  const existingPo = state.purchaseOrders.find((p) => p.id === poId);
  if (!existingPo) {
    return { state, error: "Purchase Order not found." };
  }

  const baseHistory: PurchaseOrderRemark[] =
    existingPo.remarksHistory && existingPo.remarksHistory.length > 0
      ? existingPo.remarksHistory
      : existingPo.notes?.trim()
        ? [
            {
              id: `${poId}-REM-1`,
              text: existingPo.notes.trim(),
              createdAt: existingPo.date,
              createdBy: existingPo.createdBy ?? "Purchase Manager",
            },
          ]
        : [];

  const nextRemark: PurchaseOrderRemark = {
    id: nextDocumentId(`${poId}-REM`, baseHistory.map((remark) => remark.id), 1),
    text: trimmed,
    createdAt,
    createdBy,
  };

  return {
    state: {
      ...state,
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === poId
          ? {
              ...po,
              notes: po.notes ?? trimmed,
              remarksHistory: [...baseHistory, nextRemark],
            }
          : po
      ),
    },
  };
}

/**
 * Cancels remaining pending quantities for the selected Purchase Queue rows.
 * Updates each contributing Submitted Purchase List item's `cancelledQty`,
 * removes the items from the Purchase Queue, and reconciles uncovered shortages.
 */
export function cancelPurchaseQueueItems(
  state: ProcurementState,
  queueKeys: string[],
  nowLabel?: string
): { state: ProcurementState; cancelledCount: number; error?: string } {
  if (queueKeys.length === 0) {
    return {
      state,
      cancelledCount: 0,
      error: "Select at least one item from the Purchase Queue to cancel.",
    };
  }

  const queue = buildPurchaseQueue(state);
  const selectedRows = queue.filter((q) => queueKeys.includes(q.queueKey));
  if (selectedRows.length === 0) {
    return {
      state,
      cancelledCount: 0,
      error: "No pending Purchase Queue items found for the current selection.",
    };
  }

  const cancelBySubmittedId = new Map<string, number>();
  for (const row of selectedRows) {
    for (const subRef of row.submittedItems) {
      if (subRef.pendingQty > 0) {
        cancelBySubmittedId.set(
          subRef.id,
          (cancelBySubmittedId.get(subRef.id) ?? 0) + subRef.pendingQty
        );
      }
    }
  }

  const nextSubmitted = state.submittedItems.map((sub) => {
    const cancelAmt = cancelBySubmittedId.get(sub.id) ?? 0;
    if (cancelAmt <= 0) return sub;
    return {
      ...sub,
      cancelledQty: (sub.cancelledQty ?? 0) + cancelAmt,
    };
  });

  return {
    state: reconcilePurchaseList(
      {
        ...state,
        submittedItems: nextSubmitted,
      },
      nowLabel
    ),
    cancelledCount: selectedRows.length,
  };
}

export interface GrnInput {
  id?: string;
  date: string;
  supplier: string;
  invoiceNo: string;
  invoiceDate: string;
  items: Omit<GrnLineItem, "lineId">[];
  remarks?: string;
  entryMethod?: "Manual" | "Capture" | "Attach";
  attachmentName?: string;
  createdBy?: string;
}

/**
 * Checks if another non-cancelled GRN already uses the same Supplier + Invoice No.
 */
export function hasDuplicateSupplierInvoice(
  grns: GrnRecord[],
  supplier: string,
  invoiceNo: string,
  excludeGrnId?: string
): boolean {
  const s = supplier.trim().toLowerCase();
  const inv = invoiceNo.trim().toLowerCase();
  if (!s || !inv) return false;
  return grns.some(
    (g) =>
      g.id !== excludeGrnId &&
      g.status !== "Cancelled" &&
      g.supplier.trim().toLowerCase() === s &&
      g.invoiceNo.trim().toLowerCase() === inv
  );
}

function validateGrnInput(
  input: GrnInput,
  requireAllMandatory: boolean
): string | undefined {
  if (requireAllMandatory && !input.supplier.trim()) {
    return "Please select a Supplier.";
  }
  if (requireAllMandatory && !input.invoiceNo.trim()) {
    return "Please enter the Supplier Invoice No.";
  }
  if (requireAllMandatory && !input.date.trim()) {
    return "Please select a GRN Date.";
  }
  for (const line of input.items) {
    if (line.warehouseQty < 0 || line.storeQty < 0) {
      return "Warehouse and Store quantities cannot be negative.";
    }
  }
  if (requireAllMandatory) {
    const validLines = input.items.filter(
      (l) => l.itemId.trim() !== "" && l.warehouseQty + l.storeQty > 0
    );
    if (validLines.length === 0) {
      return "Add at least one mapped item with Warehouse or Store quantity > 0.";
    }
    const unmapped = input.items.some(
      (l) => l.warehouseQty + l.storeQty > 0 && !l.itemId.trim()
    );
    if (unmapped) {
      return "All received items must be mapped to the item master.";
    }
  }
  return undefined;
}

/**
 * Creates or updates a Draft GRN without impacting physical inventory.
 */
export function saveGrnDraft(
  state: ProcurementState,
  input: GrnInput
): { state: ProcurementState; grn: GrnRecord | null; error?: string } {
  const err = validateGrnInput(input, false);
  if (err) return { state, grn: null, error: err };

  const existingGrns = state.grns ?? [];
  const existing = input.id
    ? existingGrns.find((g) => g.id === input.id)
    : undefined;

  if (existing && existing.status !== "Draft") {
    return {
      state,
      grn: null,
      error: `${existing.status} GRNs cannot be edited directly.`,
    };
  }

  const grnId = existing?.id ?? nextDocumentId(
    DOCUMENT_ID_PREFIXES.grn,
    existingGrns.map((record) => record.id),
    3,
    state.nextGrnSeq
  );

  const lines: GrnLineItem[] = input.items
    .filter(
      (l) =>
        l.itemId.trim() !== "" ||
        l.itemName.trim() !== "" ||
        (l.extractedItemName ?? "").trim() !== ""
    )
    .map((l, idx) => {
      const isMatched = l.itemId.trim() !== "";
      return {
        ...l,
        lineId: `${grnId}-L${idx + 1}`,
        warehouseQty: isMatched ? Math.max(0, Math.floor(l.warehouseQty)) : 0,
        storeQty: isMatched ? Math.max(0, Math.floor(l.storeQty)) : 0,
        excluded: !isMatched,
      };
    });

  const record: GrnRecord = {
    id: grnId,
    date: input.date,
    supplier: input.supplier.trim(),
    invoiceNo: input.invoiceNo.trim(),
    invoiceDate: input.invoiceDate,
    items: lines,
    remarks: input.remarks?.trim() || undefined,
    entryMethod: input.entryMethod ?? "Manual",
    attachmentName: input.attachmentName,
    createdBy: input.createdBy ?? "Store Manager",
    status: "Draft",
    stockApplied: false,
  };

  const nextGrns = existing
    ? existingGrns.map((g) => (g.id === grnId ? record : g))
    : [record, ...existingGrns];

  return {
    state: {
      ...state,
      grns: nextGrns,
      nextGrnSeq: existing ? state.nextGrnSeq : Number(grnId.split("-")[1]) + 1,
    },
    grn: record,
  };
}

/**
 * Submits a GRN (either new or existing Draft):
 * - Increases Warehouse, Store, and Total stock once (`stockApplied: true`).
 * - Triggers shortage recalculation via `applyGrnInward` without altering PO or PL allocations.
 */
export function submitGrn(
  state: ProcurementState,
  input: GrnInput,
  nowLabel?: string
): { state: ProcurementState; grn: GrnRecord | null; error?: string } {
  const err = validateGrnInput(input, true);
  if (err) return { state, grn: null, error: err };

  const existingGrns = state.grns ?? [];
  const existing = input.id
    ? existingGrns.find((g) => g.id === input.id)
    : undefined;

  if (existing && existing.status === "Submitted" && existing.stockApplied) {
    // Idempotent guard: never apply stock inward twice
    return { state, grn: existing };
  }
  if (existing && existing.status === "Cancelled") {
    return { state, grn: null, error: "Cancelled GRNs cannot be submitted." };
  }

  const grnId = existing?.id ?? nextDocumentId(
    DOCUMENT_ID_PREFIXES.grn,
    existingGrns.map((record) => record.id),
    3,
    state.nextGrnSeq
  );

  const lines: GrnLineItem[] = input.items
    .filter((l) => {
      const isMatched = l.itemId.trim() !== "" && l.warehouseQty + l.storeQty > 0;
      const isUnmatched =
        l.itemId.trim() === "" &&
        (l.itemName.trim() !== "" || (l.extractedItemName ?? "").trim() !== "");
      return isMatched || isUnmatched;
    })
    .map((l, idx) => {
      const isMatched = l.itemId.trim() !== "";
      return {
        ...l,
        lineId: `${grnId}-L${idx + 1}`,
        warehouseQty: isMatched ? Math.max(0, Math.floor(l.warehouseQty)) : 0,
        storeQty: isMatched ? Math.max(0, Math.floor(l.storeQty)) : 0,
        excluded: !isMatched,
      };
    });

  const record: GrnRecord = {
    id: grnId,
    date: input.date,
    supplier: input.supplier.trim(),
    invoiceNo: input.invoiceNo.trim(),
    invoiceDate: input.invoiceDate,
    items: lines,
    remarks: input.remarks?.trim() || undefined,
    entryMethod: input.entryMethod ?? "Manual",
    attachmentName: input.attachmentName,
    createdBy: input.createdBy ?? "Store Manager",
    status: "Submitted",
    stockApplied: true,
  };

  const nextWarehouse = { ...(state.warehouseStockByItem ?? {}) };
  const nextStore = { ...(state.storeStockByItem ?? {}) };

  const nextGrns = existing
    ? existingGrns.map((g) => (g.id === grnId ? record : g))
    : [record, ...existingGrns];

  let nextState: ProcurementState = {
    ...state,
    warehouseStockByItem: nextWarehouse,
    storeStockByItem: nextStore,
    grns: nextGrns,
    nextGrnSeq: existing ? state.nextGrnSeq : Number(grnId.split("-")[1]) + 1,
  };

  for (const line of lines) {
    if (line.excluded || !line.itemId.trim()) continue;
    const totalLine = line.warehouseQty + line.storeQty;
    if (totalLine <= 0) continue;
    nextWarehouse[line.itemId] =
      (nextWarehouse[line.itemId] ?? 0) + line.warehouseQty;
    nextStore[line.itemId] = (nextStore[line.itemId] ?? 0) + line.storeQty;
    nextState = applyGrnInward(nextState, line.itemId, totalLine, nowLabel);
  }

  return { state: nextState, grn: record };
}

/**
 * Cancels a Draft GRN with no stock impact.
 * Submitted GRNs cannot be cancelled.
 */
export function cancelGrn(
  state: ProcurementState,
  grnId: string
): { state: ProcurementState; error?: string } {
  const existingGrns = state.grns ?? [];
  const grn = existingGrns.find((g) => g.id === grnId);
  if (!grn) {
    return { state, error: "GRN not found." };
  }
  if (grn.status === "Cancelled") {
    return { state, error: "GRN is already cancelled." };
  }
  if (grn.status === "Submitted") {
    return { state, error: "Submitted GRNs cannot be cancelled." };
  }

  return {
    state: {
      ...state,
      grns: existingGrns.map((g) =>
        g.id === grnId ? { ...g, status: "Cancelled" } : g
      ),
    },
  };
}

export interface ReconciliationInputLine {
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: "PCS" | "Meter";
  location: StockLocation;
  expectedSystemQty: number;
  actualQty: number | null;
  remarks: string;
}

export interface ReconciliationInput {
  id?: string;
  date: string;
  createdBy?: string;
  items: ReconciliationInputLine[];
  forceAcceptSystemQtyChange?: boolean;
}

export function getLocationStock(
  state: ProcurementState,
  itemId: string,
  location: StockLocation
): number {
  if (!itemId) return 0;
  if (location === "Warehouse") {
    return state.warehouseStockByItem?.[itemId] ?? 0;
  }
  return state.storeStockByItem?.[itemId] ?? 0;
}

function validateReconciliationLines(
  input: ReconciliationInput,
  requireComplete: boolean
): string | undefined {
  if (requireComplete && !input.date.trim()) {
    return "Please select a Reconciliation Date.";
  }

  const seen = new Set<string>();
  const nonEmptyLines = input.items.filter((l) => l.itemId.trim() !== "");

  if (requireComplete && nonEmptyLines.length === 0) {
    return "Add at least one item to reconcile.";
  }

  for (const line of nonEmptyLines) {
    const key = `${line.itemId}::${line.location}`;
    if (seen.has(key)) {
      return `Duplicate item-location combination (${line.itemName} · ${line.location}).`;
    }
    seen.add(key);

    if (line.actualQty !== null) {
      if (!Number.isFinite(line.actualQty) || line.actualQty < 0) {
        return `Actual Qty for ${line.itemName} (${line.location}) cannot be negative.`;
      }
      if (line.uom === "PCS" && !Number.isInteger(line.actualQty)) {
        return `Actual Qty for ${line.itemName} (${line.location}) must be a whole number for UOM PCS.`;
      }
    } else if (requireComplete) {
      return `Enter Actual Qty for ${line.itemName} (${line.location}).`;
    }

    if (requireComplete && line.actualQty !== null) {
      const adj = line.actualQty - line.expectedSystemQty;
      if (adj !== 0 && !line.remarks.trim()) {
        return `Remarks are mandatory for non-zero adjustment on ${line.itemName} (${line.location}).`;
      }
    }
  }

  return undefined;
}

/**
 * Saves a Stock Reconciliation as Draft without impacting inventory or Stock Ledger.
 */
export function saveReconciliationDraft(
  state: ProcurementState,
  input: ReconciliationInput
): {
  state: ProcurementState;
  reconciliation: StockReconciliationRecord | null;
  error?: string;
} {
  const err = validateReconciliationLines(input, false);
  if (err) return { state, reconciliation: null, error: err };

  const existingList = state.reconciliations ?? [];
  const existing = input.id
    ? existingList.find((r) => r.id === input.id)
    : undefined;

  if (existing && existing.status === "Submitted") {
    return {
      state,
      reconciliation: null,
      error: "Submitted Stock Reconciliations cannot be edited.",
    };
  }

  const reconId = existing?.id ?? nextDocumentId(
    DOCUMENT_ID_PREFIXES.stockReconciliation,
    existingList.map((record) => formatStockAdjustmentId(record.id)),
    3,
    state.nextReconSeq
  );

  const lines: ReconciliationLineItem[] = input.items
    .filter((l) => l.itemId.trim() !== "")
    .map((l, idx) => {
      const systemQty = getLocationStock(state, l.itemId, l.location);
      const actualQty = l.actualQty;
      const adjustmentQty = actualQty !== null ? actualQty - systemQty : 0;
      return {
        lineId: `${reconId}-L${idx + 1}`,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        uom: l.uom,
        location: l.location,
        systemQty,
        actualQty,
        adjustmentQty,
        remarks: l.remarks.trim(),
      };
    });

  const record: StockReconciliationRecord = {
    id: reconId,
    date: input.date,
    items: lines,
    createdBy: input.createdBy ?? "Store Manager",
    status: "Draft",
    stockApplied: false,
  };

  const nextRecons = existing
    ? existingList.map((r) => (r.id === reconId ? record : r))
    : [record, ...existingList];

  return {
    state: {
      ...state,
      reconciliations: nextRecons,
      nextReconSeq: existing ? state.nextReconSeq : Number(reconId.split("-")[1]) + 1,
    },
    reconciliation: record,
  };
}

/**
 * Submits a Stock Reconciliation:
 * - Rechecks current system stock; if changed since preparation, prompts review.
 * - Updates Warehouse/Store and total inventory to Actual Qty.
 * - Records Stock Ledger entries for every non-zero adjustment.
 * - Idempotent: prevents repeated submission from adjusting stock twice.
 */
export function submitReconciliation(
  state: ProcurementState,
  input: ReconciliationInput,
  nowLabel?: string
): {
  state: ProcurementState;
  reconciliation: StockReconciliationRecord | null;
  systemQtyChanged?: boolean;
  error?: string;
} {
  const existingList = state.reconciliations ?? [];
  const existing = input.id
    ? existingList.find((r) => r.id === input.id)
    : undefined;

  if (existing && existing.status === "Submitted" && existing.stockApplied) {
    return { state, reconciliation: existing };
  }

  const err = validateReconciliationLines(input, true);
  if (err) return { state, reconciliation: null, error: err };

  const nonEmptyLines = input.items.filter((l) => l.itemId.trim() !== "");

  // Recheck current system quantity before applying adjustments
  if (!input.forceAcceptSystemQtyChange) {
    for (const line of nonEmptyLines) {
      const currentSys = getLocationStock(state, line.itemId, line.location);
      if (currentSys !== line.expectedSystemQty) {
        return {
          state,
          reconciliation: null,
          systemQtyChanged: true,
          error: `System Qty for ${line.itemName} (${line.location}) changed from ${line.expectedSystemQty} to ${currentSys}. Please review Actual Qty before submitting.`,
        };
      }
    }
  }

  const reconId = existing?.id ?? nextDocumentId(
    DOCUMENT_ID_PREFIXES.stockReconciliation,
    existingList.map((record) => formatStockAdjustmentId(record.id)),
    3,
    state.nextReconSeq
  );

  const nextWarehouse = { ...(state.warehouseStockByItem ?? {}) };
  const nextStore = { ...(state.storeStockByItem ?? {}) };
  const nextStock = { ...state.stockByItem };
  const newLedgerEntries: StockLedgerEntry[] = [];
  let nextLedgerSeq = Number(nextDocumentId(
    "LED",
    (state.stockLedger ?? []).map((entry) => entry.id),
    4,
    state.nextLedgerSeq
  ).split("-")[1]);

  const finalLines: ReconciliationLineItem[] = nonEmptyLines.map((l, idx) => {
    const currentSys = getLocationStock(state, l.itemId, l.location);
    const actualQty = l.actualQty ?? currentSys;
    const adjustmentQty = actualQty - currentSys;

    if (adjustmentQty !== 0) {
      if (l.location === "Warehouse") {
        nextWarehouse[l.itemId] = actualQty;
      } else {
        nextStore[l.itemId] = actualQty;
      }
      nextStock[l.itemId] =
        (nextWarehouse[l.itemId] ?? 0) + (nextStore[l.itemId] ?? 0);

      newLedgerEntries.push({
        id: `LED-${String(nextLedgerSeq).padStart(4, "0")}`,
        date: input.date,
        transactionType: "Stock Reconciliation",
        referenceId: reconId,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        location: l.location,
        movementType: adjustmentQty > 0 ? "Stock Inward" : "Stock Outward",
        qty: Math.abs(adjustmentQty),
        previousQty: currentSys,
        newQty: actualQty,
        remarks: l.remarks.trim(),
      });
      nextLedgerSeq += 1;
    }

    return {
      lineId: `${reconId}-L${idx + 1}`,
      itemId: l.itemId,
      itemCode: l.itemCode,
      itemName: l.itemName,
      uom: l.uom,
      location: l.location,
      systemQty: currentSys,
      actualQty,
      adjustmentQty,
      remarks: l.remarks.trim(),
    };
  });

  const record: StockReconciliationRecord = {
    id: reconId,
    date: input.date,
    items: finalLines,
    createdBy: input.createdBy ?? "Store Manager",
    status: "Submitted",
    stockApplied: true,
  };

  const nextRecons = existing
    ? existingList.map((r) => (r.id === reconId ? record : r))
    : [record, ...existingList];

  return {
    state: reconcilePurchaseList(
      {
        ...state,
        stockByItem: nextStock,
        warehouseStockByItem: nextWarehouse,
        storeStockByItem: nextStore,
        reconciliations: nextRecons,
        stockLedger: [...newLedgerEntries, ...(state.stockLedger ?? [])],
        nextReconSeq: existing ? state.nextReconSeq : Number(reconId.split("-")[1]) + 1,
        nextLedgerSeq,
      },
      nowLabel
    ),
    reconciliation: record,
  };
}
