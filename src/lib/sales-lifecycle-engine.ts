import { DOCUMENT_ID_PREFIXES, nextDocumentId } from "./format";

export interface SalesOrderLineItem {
  id: string;
  itemId: string;
  qty: number;
  rate: number;
  remarks?: string;
  accessoryQuantities?: Record<string, number>;
}

export interface SalesOrderRecord {
  id: string;
  quotationId: string;
  enquiryId?: string;
  partyName: string;
  salesExecutive: string;
  backupExecutive?: string;
  date: string;
  status: "Draft" | "Confirmed" | "Submitted" | "Cancelled" | "Closed";
  remarks?: string;
  items: SalesOrderLineItem[];
}

export interface ReturnLineItem {
  itemId: string;
  warehouseQty: number;
  storeQty: number;
  // Slip returns can include both standalone units and units tagged to a service.
  standaloneQty?: number;
}

export interface MaterialMovementReturnRecord {
  id: string;
  createdAt?: string;
  type: "MR" | "SR";
  sourceType: "DC" | "Sample" | "Final Order";
  sourceId: string;
  salesOrderId?: string;
  partyName: string;
  date: string;
  items: ReturnLineItem[];
  remarks?: string;
}

export type ServiceAccessoryAllocation = {
  itemId: string;
  warehouseQty: number;
  storeQty: number;
  returnedQty?: number;
};
export type SlipServiceItem = {
  itemId: string;
  accessories: ServiceAccessoryAllocation[];
  noAccessoriesUsed?: boolean;
};

export function getServiceAccessoryError(service: SlipServiceItem | undefined, name?: string): string | undefined {
  if (service?.noAccessoriesUsed === true) {
    return service.accessories.length ? "Choose either tagged accessories or “No accessories used”, not both." : undefined;
  }
  if (!service?.accessories.some((accessory) => Boolean(accessory.itemId))) {
    return `Tag an accessory${name ? ` for ${name}` : ""} or select “No accessories used”.`;
  }
}

export type SlipServiceState = {
  services?: SlipServiceItem[];
  servicesBilled?: boolean;
};
export function hasUnbilledServices(slip: SlipServiceState): boolean {
  return Boolean(slip.services?.length && !slip.servicesBilled);
}

export function returnableServiceAccessoryQty(slip: SlipServiceState, itemId: string): number {
  if (!hasUnbilledServices(slip)) return 0;
  return (slip.services ?? []).flatMap((service) => service.accessories)
    .filter((accessory) => accessory.itemId === itemId)
    .reduce((sum, accessory) => sum + Math.max(0, accessory.warehouseQty + accessory.storeQty - (accessory.returnedQty ?? 0)), 0);
}

export function returnServiceAccessories(slip: SlipServiceState, itemId: string, quantity: number): SlipServiceItem[] | undefined {
  if (!hasUnbilledServices(slip) || quantity <= 0) return slip.services;
  let remaining = quantity;
  return slip.services?.map((service) => ({
    ...service,
    accessories: service.accessories.map((accessory) => {
      if (accessory.itemId !== itemId || remaining <= 0) return accessory;
      const add = Math.min(remaining, Math.max(0, accessory.warehouseQty + accessory.storeQty - (accessory.returnedQty ?? 0)));
      remaining -= add;
      return { ...accessory, returnedQty: (accessory.returnedQty ?? 0) + add };
    }),
  }));
}


export interface DcLineItem {
  itemId: string;
  qty: number;
  warehouseQty: number;
  storeQty: number;
  returnedQty: number;
  salesReturnedQty?: number;
  billedQty: number;
  rate?: number;
}

export interface DeliveryChallanRecord extends SlipServiceState {
  id: string;
  createdAt?: string;
  salesOrderId: string;
  partyName: string;
  date: string;
  status: "Issued" | "Partially Returned" | "Returned" | "Billed" | "Cancelled";
  paymentStatus?: "Paid" | "Partial" | "Unpaid";
  remarks?: string;
  returns?: MaterialMovementReturnRecord[];
  items: DcLineItem[];
}

export interface SampleLineItem {
  itemId: string;
  qty: number;
  warehouseQty: number;
  storeQty: number;
  returnedQty: number;
  convertedQty: number;
  finalOrderQty?: number;
  rate?: number;
}

export interface SampleRecord extends SlipServiceState {
  id: string;
  createdAt?: string;
  salesOrderId?: string;
  partyName: string;
  salesExecutive?: string;
  issueDate: string;
  expectedReturnDate: string;
  remarks?: string;
  status: "Issued" | "Partially Returned" | "Returned" | "Converted";
  paymentStatus?: "Paid" | "Partial" | "Unpaid";
  returns?: MaterialMovementReturnRecord[];
  items: SampleLineItem[];
}

export type QuantityLedgerReturnLine = {
  itemId: string;
  total: number;
  warehouse: number;
  store: number;
  locationUnknown?: boolean;
};

export function getQuantityLedgerReturnLine(
  line: ReturnLineItem,
  standaloneQty = line.warehouseQty + line.storeQty
): QuantityLedgerReturnLine | undefined {
  if (standaloneQty <= 0) return;
  const mixed = standaloneQty < line.warehouseQty + line.storeQty;
  const locationUnknown = mixed && line.warehouseQty > 0 && line.storeQty > 0;
  return {
    itemId: line.itemId,
    total: standaloneQty,
    warehouse: mixed && line.storeQty === 0 ? standaloneQty : mixed ? 0 : line.warehouseQty,
    store: mixed && line.warehouseQty === 0 ? standaloneQty : mixed ? 0 : line.storeQty,
    ...(locationUnknown ? { locationUnknown } : {}),
  };
}

export function getStandaloneSlipReturns(slip: DeliveryChallanRecord | SampleRecord) {
  const standaloneByItem = new Map<string, number>();
  for (const line of slip.items) {
    standaloneByItem.set(line.itemId, (standaloneByItem.get(line.itemId) ?? 0) + (line.returnedQty ?? 0));
  }
  const mixedHistory = new Set(
    (slip.services ?? []).flatMap((service) => service.accessories)
      .filter((accessory) => (accessory.returnedQty ?? 0) > 0)
      .map((accessory) => accessory.itemId)
  );
  const returns = slip.returns ?? [];

  // Legacy records lacked attribution. Cap their contribution at the recorded
  // standalone total, after reserving the units explicitly attributed on newer returns.
  for (const record of returns) {
    for (const line of record.items) {
      if (line.standaloneQty === undefined || !mixedHistory.has(line.itemId)) continue;
      standaloneByItem.set(line.itemId, (standaloneByItem.get(line.itemId) ?? 0) - line.standaloneQty);
    }
  }

  return returns.map((record) => ({
    ...record,
    items: record.items.flatMap((line) => {
      if (!standaloneByItem.has(line.itemId)) return [];
      let quantity = line.standaloneQty;
      if (quantity === undefined && mixedHistory.has(line.itemId)) {
        const remaining = Math.max(0, standaloneByItem.get(line.itemId) ?? 0);
        quantity = Math.min(line.warehouseQty + line.storeQty, remaining);
        standaloneByItem.set(line.itemId, remaining - quantity);
      }
      const projected = getQuantityLedgerReturnLine(line, quantity);
      return projected ? [projected] : [];
    }),
  }));
}

export type FinancialTransactionType =
  | "Payment"
  | "Refund"
  | "Credit Note"
  | "Debit Note";

export interface FinancialTransactionRecord {
  id: string;
  createdAt?: string;
  salesOrderId: string;
  quotationId?: string;
  enquiryId?: string;
  partyName: string;
  date: string;
  type: FinancialTransactionType;
  amount: number;
  mode?: string;
  reference?: string;
  remarks?: string;
  evidenceName?: string;
  status: "Finalized" | "Pending";
}

export interface FollowUpRecord {
  id: string;
  salesOrderId?: string;
  sampleId?: string;
  partyName: string;
  dueDate: string;
  title: string;
  remarks?: string;
  completed: boolean;
}

export function validateUomQuantity(qty: number, uom: string): string | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return "Quantity must be greater than zero.";
  }
  const normalized = (uom || "").trim().toUpperCase();
  if (normalized === "PCS" || normalized === "NOS" || normalized === "UNIT") {
    if (!Number.isInteger(qty)) {
      return `Fractional quantity (${qty}) is not allowed for ${uom}.`;
    }
  }
  return null;
}

export function applyLocationStockDeduction(
  warehouseStock: Record<string, number>,
  storeStock: Record<string, number>,
  itemId: string,
  warehouseQty: number,
  storeQty: number
): {
  warehouseStock: Record<string, number>;
  storeStock: Record<string, number>;
  error?: string;
} {
  if (warehouseQty < 0 || storeQty < 0) {
    return {
      warehouseStock,
      storeStock,
      error: "Quantities cannot be negative.",
    };
  }
  const availWh = warehouseStock[itemId] ?? 0;
  const availSt = storeStock[itemId] ?? 0;
  if (warehouseQty > availWh) {
    return {
      warehouseStock,
      storeStock,
      error: `Insufficient Warehouse stock for ${itemId}: requested ${warehouseQty}, available ${availWh}.`,
    };
  }
  if (storeQty > availSt) {
    return {
      warehouseStock,
      storeStock,
      error: `Insufficient Store stock for ${itemId}: requested ${storeQty}, available ${availSt}.`,
    };
  }
  return {
    warehouseStock: {
      ...warehouseStock,
      [itemId]: availWh - warehouseQty,
    },
    storeStock: {
      ...storeStock,
      [itemId]: availSt - storeQty,
    },
  };
}

export function applyLocationStockAddition(
  warehouseStock: Record<string, number>,
  storeStock: Record<string, number>,
  itemId: string,
  warehouseQty: number,
  storeQty: number
): {
  warehouseStock: Record<string, number>;
  storeStock: Record<string, number>;
  error?: string;
} {
  if (warehouseQty < 0 || storeQty < 0) {
    return {
      warehouseStock,
      storeStock,
      error: "Quantities cannot be negative.",
    };
  }
  const availWh = warehouseStock[itemId] ?? 0;
  const availSt = storeStock[itemId] ?? 0;
  return {
    warehouseStock: {
      ...warehouseStock,
      [itemId]: availWh + warehouseQty,
    },
    storeStock: {
      ...storeStock,
      [itemId]: availSt + storeQty,
    },
  };
}

/**
 * Customer Balance = Total Billed − Payments Received + Refunds − Applied Credit Notes + Applied Debit Notes
 * Positive: Amount receivable
 * Negative: Customer advance or credit
 * Zero: Financially settled
 * Pending adjustments do not impact the balance until finalized.
 */
export function computeCustomerBalance(
  totalBilled: number,
  transactions: FinancialTransactionRecord[]
): {
  totalBilled: number;
  paymentsReceived: number;
  refunds: number;
  appliedCreditNotes: number;
  appliedDebitNotes: number;
  pendingAdjustments: number;
  balance: number;
} {
  let paymentsReceived = 0;
  let refunds = 0;
  let appliedCreditNotes = 0;
  let appliedDebitNotes = 0;
  let pendingAdjustments = 0;

  for (const tx of transactions) {
    if (tx.status === "Pending") {
      pendingAdjustments += tx.amount;
      continue;
    }
    if (tx.type === "Payment") paymentsReceived += tx.amount;
    else if (tx.type === "Refund") refunds += tx.amount;
    else if (tx.type === "Credit Note") appliedCreditNotes += tx.amount;
    else if (tx.type === "Debit Note") appliedDebitNotes += tx.amount;
  }

  const balance =
    totalBilled -
    paymentsReceived +
    refunds -
    appliedCreditNotes +
    appliedDebitNotes;

  return {
    totalBilled,
    paymentsReceived,
    refunds,
    appliedCreditNotes,
    appliedDebitNotes,
    pendingAdjustments,
    balance,
  };
}

export interface ItemQuantityLedgerSummary {
  itemId: string;
  issued: number;
  returned: number;
  billed: number;
  withCustomer: number;
  pendingBilling: number;
}

/**
 * Computes item-specific quantity ledger totals independently per Item Master ID.
 * Never aggregates quantities across unrelated items.
 */
export function computeItemQuantityLedger(
  itemId: string,
  dcs: DeliveryChallanRecord[],
  directBilledQty: number = 0
): ItemQuantityLedgerSummary {
  let issued = 0;
  let returned = 0;
  let dcBilled = 0;

  for (const dc of dcs) {
    for (const line of dc.items) {
      if (line.itemId !== itemId) continue;
      issued += line.qty;
      returned += line.returnedQty;
      dcBilled += line.billedQty;
    }
  }

  const totalIssued = issued + directBilledQty;
  const totalBilled = dcBilled + directBilledQty;
  const withCustomer = Math.max(0, totalIssued - returned);
  const pendingBilling = Math.max(0, withCustomer - totalBilled);

  return {
    itemId,
    issued: totalIssued,
    returned,
    billed: totalBilled,
    withCustomer,
    pendingBilling,
  };
}

export interface BudgetRevisionEntry {
  id: string;
  previousAmount: number;
  newAmount: number;
  reason: string;
  date: string;
  revisedBy: string;
}

export interface BudgetAllocationRecord {
  id: string;
  budgetUserId?: string;
  salesOrderId: string;
  customerName: string;
  salesExecutive: string;
  allocatedBudget: number;
  allocationDate: string;
  remarks?: string;
  status: "Active" | "Closed";
  revisions: BudgetRevisionEntry[];
}

export interface ExpenseRecord {
  id: string;
  paidOn?: string;
  budgetUserId?: string;
  salesOrderId: string;
  quotationId?: string;
  enquiryId?: string;
  date: string;
  category: string;
  amount: number;
  remarks: string;
  status: "Active" | "Cancelled";
}

export interface FinalOrderLineItem {
  itemId: string;
  nonStock?: boolean;
  itemName?: string;
  uom?: string;
  qty: number;
  warehouseQty?: number;
  storeQty?: number;
  rate: number;
  dcId?: string;
  sampleId?: string;
  salesReturnedQty?: number;
}

export function getFinalOrderTotals(items: readonly FinalOrderLineItem[]) {
  const totalExGst = items.reduce((sum, item) => sum + item.qty * item.rate, 0);
  return { totalExGst, totalAmount: Math.round(totalExGst * 1.18) };
}

export type RegularSlipLine = {
  itemId: string;
  parentItemId?: string;
  qty: number;
  warehouseQty: number;
  storeQty: number;
};

export function updateRegularSlipSplit(
  line: RegularSlipLine,
  facility: "warehouseQty" | "storeQty",
  quantity: number,
  balanceOtherFacility: boolean,
): RegularSlipLine {
  const updated = { ...line, [facility]: quantity };
  if (!balanceOtherFacility || !Number.isFinite(quantity) || quantity < 0 || quantity > line.qty) {
    return updated;
  }
  const otherFacility = facility === "warehouseQty" ? "storeQty" : "warehouseQty";
  return { ...updated, [otherFacility]: Number((line.qty - quantity).toFixed(10)) };
}

export function prepareRegularSlipDraftLines(
  previewLines: RegularSlipLine[],
  previousLines: RegularSlipLine[] = []
): RegularSlipLine[] {
  const remaining = [...previousLines];
  return previewLines.map((line) => {
    const index = remaining.findIndex((previous) =>
      previous.itemId === line.itemId && previous.parentItemId === line.parentItemId && previous.qty === line.qty
    );
    return index === -1
      ? { ...line, warehouseQty: 0, storeQty: 0 }
      : remaining.splice(index, 1)[0];
  });
}

export type SlipBillingSelection = { dcIds: string[]; sampleIds: string[] };
export type RegularSlip = {
  id: string;
  lines: RegularSlipLine[];
  requestedItems?: FinalOrderLineItem[];
  /** Legacy Express Bill draft field. Ignored when billing the order balance. */
  excludedDirectItemIds?: string[];
  selectedSlips?: SlipBillingSelection;
  services?: SlipServiceItem[];
};

export interface FinalOrderRecord {
  regularSlip?: RegularSlip;
  id: string;
  createdAt?: string;
  salesOrderId: string;
  quotationId: string;
  partyName: string;
  salesExecutive: string;
  tallyInvoiceId?: string;
  tallyInvoiceDate?: string;
  date: string;
  status: "Draft" | "Submitted";
  billingScope?: "Sales Order" | "Slip";
  dcIds?: string[];
  sampleIds?: string[];
  items?: FinalOrderLineItem[];
  returns?: MaterialMovementReturnRecord[];
  totalExGst?: number;
  totalAmount?: number;
}

export function canSalesReturnFinalOrder(
  order: Pick<FinalOrderRecord, "status">
): boolean {
  return order.status === "Submitted";
}

export function finalOrdersEligibleForSalesReturn<
  T extends Pick<FinalOrderRecord, "salesOrderId" | "status">,
>(finalOrders: T[], salesOrderId?: string): T[] {
  return finalOrders.filter(
    (order) =>
      canSalesReturnFinalOrder(order) &&
      (!salesOrderId || order.salesOrderId === salesOrderId)
  );
}

export function returnableFinalOrderQty(
  line: FinalOrderLineItem,
  deliveryChallans: DeliveryChallanRecord[]
): number {
  if (line.nonStock) return 0;
  const dc = deliveryChallans.find((record) => record.id === line.dcId);
  const legacyReturned = (dc?.returns ?? [])
    .filter((record) => record.type === "SR")
    .flatMap((record) => record.items)
    .filter((item) => item.itemId === line.itemId)
    .reduce((sum, item) => sum + item.warehouseQty + item.storeQty, 0);
  return Math.max(0, line.qty - (line.salesReturnedQty ?? 0) - legacyReturned);
}

export function nextFinalOrderId(
  finalOrders: Pick<FinalOrderRecord, "id">[]
): string {
  const usedIds = finalOrders.map(
    ({ id }) => id.match(/^(FO-\d+)/)?.[1] ?? id
  );
  return nextDocumentId(DOCUMENT_ID_PREFIXES.finalOrder, usedIds);
}

/**
 * Matches financial transactions or expenses to a sales lifecycle without duplication.
 */
export function filterLifecycleRecords<
  T extends { id: string; salesOrderId?: string; quotationId?: string; enquiryId?: string }
>(
  records: T[],
  scope: { salesOrderId?: string; quotationId?: string; enquiryId?: string }
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const rec of records) {
    if (seen.has(rec.id)) continue;
    const matchSo =
      Boolean(scope.salesOrderId) && rec.salesOrderId === scope.salesOrderId;
    const matchQtn =
      Boolean(scope.quotationId) && rec.quotationId === scope.quotationId;
    const matchEnq =
      Boolean(scope.enquiryId) && rec.enquiryId === scope.enquiryId;
    if (matchSo || matchQtn || matchEnq) {
      seen.add(rec.id);
      result.push(rec);
    }
  }
  return result;
}

/**
 * Only active recorded expenses are deducted against the allocated budget.
 * Remaining budget is never clamped to zero (over-budget is negative).
 */
export function computeBudgetSummary(
  budget: BudgetAllocationRecord,
  expenses: ExpenseRecord[],
  scope?: { quotationId?: string; enquiryId?: string }
): {
  allocated: number;
  utilized: number;
  remaining: number;
  utilizationPct: number;
  isOverBudget: boolean;
} {
  const matched = filterLifecycleRecords(expenses, {
    salesOrderId: budget.salesOrderId,
    quotationId: scope?.quotationId,
    enquiryId: scope?.enquiryId,
  });
  let utilized = 0;
  for (const exp of matched) {
    if (exp.status !== "Active") continue;
    utilized += exp.amount;
  }
  const allocated = budget.allocatedBudget;
  const remaining = allocated - utilized;
  const utilizationPct = allocated > 0 ? Math.round((utilized / allocated) * 100) : 0;
  return {
    allocated,
    utilized,
    remaining,
    utilizationPct,
    isOverBudget: remaining < 0,
  };
}

export function validateAndApplySampleConversion(params: {
  samples: SampleRecord[];
  salesOrders: SalesOrderRecord[];
  fulfilledBySoItem: Record<string, number>;
  itemUoms: Record<string, string>;
  input: {
    sampleId: string;
    salesOrderId: string;
    items: { itemId: string; qty: number }[];
  };
}): {
  samples: SampleRecord[];
  error?: string;
} {
  const { samples, salesOrders, fulfilledBySoItem, itemUoms, input } = params;

  if (!input.items || input.items.length === 0) {
    return { samples, error: "Select at least one sample item to convert." };
  }

  const sample = samples.find((s) => s.id === input.sampleId);
  if (!sample) {
    return { samples, error: `Sample ${input.sampleId} not found.` };
  }

  const so = salesOrders.find((s) => s.id === input.salesOrderId);
  if (!so) {
    return { samples, error: `Sales Order ${input.salesOrderId} not found.` };
  }

  if (so.status === "Cancelled" || so.status === "Closed") {
    return {
      samples,
      error: `Cannot convert sample against ${so.status} Sales Order ${so.id}.`,
    };
  }

  if (
    sample.partyName.trim() &&
    so.partyName.trim() &&
    sample.partyName.trim().toLowerCase() !== so.partyName.trim().toLowerCase()
  ) {
    return {
      samples,
      error: `Sample ${sample.id} belongs to ${sample.partyName}, not ${so.partyName}.`,
    };
  }

  if (sample.salesOrderId && sample.salesOrderId !== so.id) {
    return {
      samples,
      error: `Sample ${sample.id} is already linked to ${sample.salesOrderId} and cannot be converted to ${so.id}.`,
    };
  }

  // Aggregate requested quantities per itemId to prevent duplicate line bypasses
  const requestedByItem = new Map<string, number>();
  for (const conv of input.items) {
    if (!Number.isFinite(conv.qty) || conv.qty <= 0) {
      return {
        samples,
        error: `Conversion quantity for ${conv.itemId} must be greater than zero.`,
      };
    }
    const uomErr = validateUomQuantity(conv.qty, itemUoms[conv.itemId] ?? "PCS");
    if (uomErr) {
      return { samples, error: uomErr };
    }
    requestedByItem.set(
      conv.itemId,
      (requestedByItem.get(conv.itemId) ?? 0) + conv.qty
    );
  }

  for (const [itemId, totalQty] of requestedByItem.entries()) {
    const sampleLine = sample.items.find((l) => l.itemId === itemId);
    if (!sampleLine) {
      return { samples, error: `Item ${itemId} not found on ${sample.id}.` };
    }
    const outstandingSample =
      sampleLine.qty - sampleLine.returnedQty - sampleLine.convertedQty;
    if (totalQty > outstandingSample) {
      return {
        samples,
        error: `Cannot convert ${totalQty} units of ${itemId}; only ${outstandingSample} sample units are eligible.`,
      };
    }

    const soLine = so.items.find((l) => l.itemId === itemId);
    if (!soLine) {
      return {
        samples,
        error: `Item ${itemId} does not exist on Sales Order ${so.id}.`,
      };
    }
    const alreadyFulfilled = fulfilledBySoItem[itemId] ?? 0;
    const remainingSoFulfilment = Math.max(0, soLine.qty - alreadyFulfilled);
    if (totalQty > remainingSoFulfilment) {
      return {
        samples,
        error: `Cannot convert ${totalQty} units of ${itemId}; Sales Order ${so.id} only has ${remainingSoFulfilment} units pending fulfilment.`,
      };
    }
  }

  const updatedItems = sample.items.map((line) => {
    const add = requestedByItem.get(line.itemId) ?? 0;
    return add > 0
      ? { ...line, convertedQty: line.convertedQty + add }
      : line;
  });
  const allDone = updatedItems.every(
    (l) => l.returnedQty + l.convertedQty >= l.qty
  );

  const nextSamples = samples.map((s) =>
    s.id === sample.id
      ? {
          ...s,
          salesOrderId: s.salesOrderId || so.id,
          status: allDone ? ("Converted" as const) : s.status,
          items: updatedItems,
        }
      : s
  );

  return { samples: nextSamples };
}

export function validateAndPrepareFinalOrder(params: {
  salesOrders: SalesOrderRecord[];
  deliveryChallans: DeliveryChallanRecord[];
  samples?: SampleRecord[];
  finalOrders: FinalOrderRecord[];
  warehouseStock: Record<string, number>;
  storeStock: Record<string, number>;
  fulfilledBySoItem: Record<string, number>;
  itemUoms: Record<string, string>;
  itemMeta: Record<string, { itemCode: string; itemName: string; maintainStock?: boolean }>;
  preview?: boolean;
  input: {
    regularSlip?: RegularSlip;
    salesOrderId: string;
    quotationId?: string;
    partyName: string;
    salesExecutive: string;
    billingScope?: FinalOrderRecord["billingScope"];
    dcIds?: string[];
    sampleIds?: string[];
    items?: FinalOrderLineItem[];
    directItems?: FinalOrderLineItem[];
    serviceAmounts?: Record<string, number>;
    services?: SlipServiceItem[];
    id?: string;
    date?: string;
    status?: "Draft" | "Submitted";
  };
}): {
  finalOrder: FinalOrderRecord | null;
  deliveryChallans: DeliveryChallanRecord[];
  samples: SampleRecord[];
  warehouseStock: Record<string, number>;
  storeStock: Record<string, number>;
  billedItems: FinalOrderLineItem[];
  accessoryDeductions: FinalOrderLineItem[];
  isDirect: boolean;
  allocationLines: RegularSlipLine[];
  directServiceIds: string[];
  lockServiceAmounts: boolean;
  completesSalesOrder: boolean;
  error?: string;
} {
  const {
    salesOrders,
    deliveryChallans,
    samples = [],
    finalOrders,
    warehouseStock,
    storeStock,
    fulfilledBySoItem,
    itemUoms,
    itemMeta,
    input,
  } = params;

  const noOp = (error: string) => ({
    finalOrder: null,
    deliveryChallans,
    samples,
    warehouseStock,
    storeStock,
    billedItems: [],
    accessoryDeductions: [],
    isDirect: false,
    allocationLines: [],
    directServiceIds: [],
    lockServiceAmounts: false,
    completesSalesOrder: false,
    error,
  });

  const so = salesOrders.find((s) => s.id === input.salesOrderId);
  if (!so) {
    return noOp(`Sales Order ${input.salesOrderId} not found.`);
  }
  if (so.status === "Cancelled") {
    return noOp(`Cannot bill cancelled Sales Order ${so.id}.`);
  }

  if (input.regularSlip && finalOrders.some((order) =>
    order.salesOrderId === so.id && order.regularSlip?.id === input.regularSlip?.id
  )) {
    return noOp("This Regular Slip has already been submitted.");
  }

  // Compute already-billed qty per item across existing Final Orders for this SO
  const alreadyBilledByItem = new Map<string, number>();
  const alreadyBilledAmountByItem = new Map<string, number>();
  for (const fo of finalOrders) {
    if (fo.salesOrderId !== so.id) continue;
    for (const line of fo.items ?? []) {
      alreadyBilledByItem.set(
        line.itemId,
        (alreadyBilledByItem.get(line.itemId) ?? 0) + line.qty
      );
      if (itemMeta[line.itemId]?.maintainStock === false) {
        alreadyBilledAmountByItem.set(line.itemId, (alreadyBilledAmountByItem.get(line.itemId) ?? 0) + line.qty * line.rate);
      }
    }
  }

  const rawDcIds = input.dcIds ?? [];
  const uniqueDcIds = Array.from(new Set(rawDcIds));
  const uniqueSampleIds = Array.from(new Set(input.sampleIds ?? []));
  const targetDcs: DeliveryChallanRecord[] = [];

  for (const dcId of uniqueDcIds) {
    const dc = deliveryChallans.find((d) => d.id === dcId);
    if (!dc) {
      return noOp(`Delivery Challan ${dcId} not found.`);
    }
    if (dc.salesOrderId !== so.id) {
      return noOp(
        `Delivery Challan ${dc.id} belongs to ${dc.salesOrderId}, not ${so.id}.`
      );
    }
    if (
      dc.partyName.trim() &&
      so.partyName.trim() &&
      dc.partyName.trim().toLowerCase() !== so.partyName.trim().toLowerCase()
    ) {
      return noOp(
        `Delivery Challan ${dc.id} belongs to ${dc.partyName}, not ${so.partyName}.`
      );
    }
    if (dc.status === "Cancelled" || dc.status === "Returned") {
      return noOp(`Cannot bill ${dc.status.toLowerCase()} Delivery Challan ${dc.id}.`);
    }
    targetDcs.push(dc);
  }

  const targetSamples: SampleRecord[] = [];
  for (const sampleId of uniqueSampleIds) {
    const sample = samples.find((s) => s.id === sampleId);
    if (!sample) return noOp(`Sample ${sampleId} not found.`);
    if (sample.salesOrderId !== so.id) {
      return noOp(`Sample ${sample.id} does not belong to Sales Order ${so.id}.`);
    }
    if (sample.status === "Returned") {
      return noOp(`Cannot bill returned Sample ${sample.id}.`);
    }
    targetSamples.push(sample);
  }

  const billedItems: FinalOrderLineItem[] = [];
  const accessoryDeductions: FinalOrderLineItem[] = [];
  const dcBilledUpdates = new Map<string, Map<string, number>>();
  let nextWh = { ...warehouseStock };
  let nextSt = { ...storeStock };
  let nextDcs = deliveryChallans;
  let nextSamples = samples;
  const isDirect = targetDcs.length === 0 && targetSamples.length === 0;
  const billOrderBalance = input.billingScope === "Sales Order";

  const serviceIdsFromSlips = new Set([...targetDcs, ...targetSamples]
    .filter(hasUnbilledServices)
    .flatMap((slip) => (slip.services ?? []).map((service) => service.itemId)));
  const directServiceIds = new Set<string>();
  for (const line of so.items) {
    if (itemMeta[line.itemId]?.maintainStock !== false) continue;
    if (billOrderBalance && serviceIdsFromSlips.has(line.itemId)) continue;
    const previousAmount = alreadyBilledAmountByItem.get(line.itemId);
    if ((billOrderBalance && (previousAmount === undefined || line.rate > previousAmount)) ||
      (input.directItems ?? input.items ?? []).some((item) => item.itemId === line.itemId)) {
      directServiceIds.add(line.itemId);
    }
  }
  const serviceIds = new Set([...serviceIdsFromSlips, ...directServiceIds]);
  const allocationLines: RegularSlipLine[] = [];

  function pendingStockFulfilment(itemId: string, orderedQty: number, includeSlipIssuance = input.directItems !== undefined) {
    let fulfilled = fulfilledBySoItem[itemId] ?? 0;
    if (includeSlipIssuance) {
      // Samples can be issued before their quantities enter procurement fulfilment.
      const issuedFromSlips = [...deliveryChallans.filter((dc) => dc.status !== "Cancelled"), ...samples]
        .filter((slip) => slip.salesOrderId === input.salesOrderId)
        .flatMap<DcLineItem | SampleLineItem>((slip) => slip.items)
        .filter((line) => line.itemId === itemId)
        .reduce((sum, line) => sum + Math.max(0, line.qty - line.returnedQty), 0);
      const issuedDirectly = finalOrders.filter((order) => order.salesOrderId === input.salesOrderId)
        .flatMap((order) => order.items ?? [])
        .filter((line) => line.itemId === itemId && line.warehouseQty !== undefined)
        .reduce((sum, line) => sum + line.qty, 0);
      fulfilled = Math.max(fulfilled, issuedFromSlips + issuedDirectly);
    }
    return Math.max(0, orderedQty - fulfilled);
  }

  function allocateStock(itemId: string, qty: number, requested?: FinalOrderLineItem, parentItemId?: string) {
    const supplied = input.regularSlip?.lines[allocationLines.length];
    if (input.regularSlip && (!supplied || supplied.itemId !== itemId ||
      supplied.parentItemId !== parentItemId || supplied.qty !== qty)) {
      return "The quantities to issue have changed. Review the Regular Slip again.";
    }
    const warehouseQty = supplied?.warehouseQty ?? requested?.warehouseQty ??
      Math.min(Math.max(0, nextWh[itemId] ?? 0), qty);
    const storeQty = supplied?.storeQty ?? requested?.storeQty ?? qty - warehouseQty;
    if (supplied && (Math.abs(warehouseQty + storeQty - qty) > 1e-8 ||
      [warehouseQty, storeQty].some((amount) => amount !== 0 &&
        validateUomQuantity(amount, itemUoms[itemId] ?? "PCS")))) {
      return `Enter a valid Warehouse and Store split for ${itemMeta[itemId]?.itemName ?? itemId}.`;
    }
    if (params.preview) {
      nextWh[itemId] = (nextWh[itemId] ?? 0) - warehouseQty;
      nextSt[itemId] = (nextSt[itemId] ?? 0) - storeQty;
    } else {
      const stock = applyLocationStockDeduction(nextWh, nextSt, itemId, warehouseQty, storeQty);
      if (stock.error) return stock.error;
      nextWh = stock.warehouseStock;
      nextSt = stock.storeStock;
    }
    const allocation = { itemId, parentItemId, qty, warehouseQty, storeQty };
    allocationLines.push(allocation);
    return allocation;
  }

  if (!isDirect) {
    if (!billOrderBalance && input.items && input.items.length > 0) {
      // Aggregate by itemId so duplicate DC line selections cannot over-bill
      const requestedByItem = new Map<string, { qty: number; rate: number }>();
      for (const req of input.items) {
        if (!Number.isFinite(req.qty) || req.qty <= 0) {
          return noOp(`Billing quantity for ${req.itemId} must be greater than zero.`);
        }
        const uomErr = validateUomQuantity(req.qty, itemUoms[req.itemId] ?? "PCS");
        if (uomErr) return noOp(uomErr);
        const prev = requestedByItem.get(req.itemId);
        requestedByItem.set(req.itemId, {
          qty: (prev?.qty ?? 0) + req.qty,
          rate: req.rate ?? prev?.rate ?? 0,
        });
      }

      for (const [itemId, req] of requestedByItem.entries()) {
        const soLine = so.items.find((l) => l.itemId === itemId);
        if (!soLine) {
          return noOp(`Item ${itemId} does not belong to Sales Order ${so.id}.`);
        }
        const totalBilledSoFar = alreadyBilledByItem.get(itemId) ?? 0;
        if (totalBilledSoFar + req.qty > soLine.qty) {
          return noOp(
            `Cannot bill ${req.qty} units of ${itemId}; exceeds Sales Order quantity (${soLine.qty}).`
          );
        }

        let remainingToBill = req.qty;
        for (const dc of targetDcs) {
          const line = dc.items.find((l) => l.itemId === itemId);
          if (!line) continue;
          const alreadyAlloc = dcBilledUpdates.get(dc.id)?.get(itemId) ?? 0;
          const eligible = line.qty - line.returnedQty - line.billedQty - alreadyAlloc;
          if (eligible <= 0) continue;
          const take = Math.min(eligible, remainingToBill);
          if (!dcBilledUpdates.has(dc.id)) dcBilledUpdates.set(dc.id, new Map());
          dcBilledUpdates.get(dc.id)!.set(itemId, alreadyAlloc + take);
          remainingToBill -= take;
          if (remainingToBill <= 0) break;
        }
        if (remainingToBill > 0) {
          return noOp(
            `Cannot include ${req.qty} units of ${itemId} in this Final Order; insufficient unbilled DC quantity.`
          );
        }
        const meta = itemMeta[itemId];
        billedItems.push({
          itemId,
          itemName: meta?.itemName ?? itemId,
          uom: itemUoms[itemId] ?? "PCS",
          qty: req.qty,
          rate: req.rate || soLine.rate,
        });
      }
    } else {
      const appendEligibleLine = (
        sourceId: string,
        itemId: string,
        qty: number,
        rate: number | undefined,
        sourceType: "dc" | "sample"
      ) => {
        if (qty <= 0) return null;
        if (itemMeta[itemId]?.maintainStock === false) return "Non-stock items cannot be billed from slips.";
        const soLine = so.items.find((l) => l.itemId === itemId);
        if (!soLine) {
          return `Item ${itemId} on ${sourceId} does not belong to Sales Order ${so.id}.`;
        }
        const alreadyBilled = alreadyBilledByItem.get(itemId) ?? 0;
        const staged = billedItems
          .filter((b) => b.itemId === itemId)
          .reduce((sum, b) => sum + b.qty, 0);
        if (alreadyBilled + staged + qty > soLine.qty) {
          return `Cannot bill ${qty} units of ${itemId}; exceeds Sales Order quantity (${soLine.qty}).`;
        }
        const meta = itemMeta[itemId];
        billedItems.push({
          itemId,
          itemName: meta?.itemName ?? itemId,
          uom: itemUoms[itemId] ?? "PCS",
          qty,
          rate: rate ?? soLine.rate,
          ...(sourceType === "dc" ? { dcId: sourceId } : { sampleId: sourceId }),
        });
        return null;
      };

      for (const dc of targetDcs) {
        for (const line of dc.items) {
          const eligible = line.qty - line.returnedQty - line.billedQty;
          if (eligible <= 0) continue;
          const error = appendEligibleLine(dc.id, line.itemId, eligible, line.rate, "dc");
          if (error) return noOp(error);
          if (!dcBilledUpdates.has(dc.id)) dcBilledUpdates.set(dc.id, new Map());
          dcBilledUpdates.get(dc.id)!.set(line.itemId, eligible);
        }
      }

      const sampleConvertedUpdates = new Map<string, Map<string, number>>();
      for (const sample of targetSamples) {
        for (const line of sample.items) {
          const eligible = line.qty - line.returnedQty - (line.finalOrderQty ?? 0);
          if (eligible <= 0) continue;
          const error = appendEligibleLine(sample.id, line.itemId, eligible, line.rate, "sample");
          if (error) return noOp(error);
          if (!sampleConvertedUpdates.has(sample.id)) sampleConvertedUpdates.set(sample.id, new Map());
          sampleConvertedUpdates.get(sample.id)!.set(line.itemId, eligible);
        }
      }

      nextSamples = samples.map((sample) => {
        const updates = sampleConvertedUpdates.get(sample.id);
        const billsServices = uniqueSampleIds.includes(sample.id) && hasUnbilledServices(sample);
        if (!updates && !billsServices) return sample;
        const nextItems = sample.items.map((line) => ({
          ...line,
          finalOrderQty: (line.finalOrderQty ?? 0) + (updates?.get(line.itemId) ?? 0),
        }));
        return { ...sample, items: nextItems, ...(billsServices ? { servicesBilled: true } : {}) };
      });
    }

    if (!billOrderBalance && billedItems.length === 0 && serviceIdsFromSlips.size === 0) {
      return noOp(
        "No quantities remain on the selected DC or Sample slip(s) that are not already included in a Final Order."
      );
    }

    nextDcs = deliveryChallans.map((dc) => {
      const updates = dcBilledUpdates.get(dc.id);
      const billsServices = uniqueDcIds.includes(dc.id) && hasUnbilledServices(dc);
      if (!updates && !billsServices) return dc;
      const nextItems = dc.items.map((line) => {
        const add = updates?.get(line.itemId) ?? 0;
        return add > 0 ? { ...line, billedQty: line.billedQty + add } : line;
      });
      const fullyBilled = nextItems.every(
        (l) => l.billedQty + l.returnedQty >= l.qty
      );
      return {
        ...dc,
        status: fullyBilled && (!hasUnbilledServices(dc) || billsServices) ? ("Billed" as const) : dc.status,
        ...(billsServices ? { servicesBilled: true } : {}),
        items: nextItems,
      };
    });
  }
  if (isDirect || billOrderBalance || input.directItems !== undefined) {
    const billedFromSlips = new Map<string, number>();
    for (const line of billedItems) {
      billedFromSlips.set(line.itemId, (billedFromSlips.get(line.itemId) ?? 0) + line.qty);
    }
    const directItems: FinalOrderLineItem[] = billOrderBalance
      ? so.items.flatMap((line) => {
          if (itemMeta[line.itemId]?.maintainStock === false) return [];
          const orderedQty = line.qty;
          const qty = orderedQty - (alreadyBilledByItem.get(line.itemId) ?? 0) -
            (billedFromSlips.get(line.itemId) ?? 0);
          if (qty <= 0) return [];
          return [{
            itemId: line.itemId,
            itemName: itemMeta[line.itemId]?.itemName ?? line.itemId,
            uom: itemUoms[line.itemId] ?? "PCS",
            qty,
            rate: line.rate,
          }];
        })
      : input.directItems ?? input.items ?? [];
    if (directItems.length === 0 && billedItems.length === 0 && serviceIds.size === 0) {
      return noOp(billOrderBalance
        ? "All items on this Sales Order are already included in Final Orders."
        : "Select at least one item to bill.");
    }
    for (const req of directItems) {
      if (!Number.isFinite(req.qty) || req.qty <= 0) {
        return noOp(`Billing quantity for ${req.itemId} must be greater than zero.`);
      }
      const uomErr = validateUomQuantity(req.qty, itemUoms[req.itemId] ?? "PCS");
      if (uomErr) return noOp(uomErr);

      const soLine = so.items.find((l) => l.itemId === req.itemId);
      if (!soLine) {
        return noOp(`Item ${req.itemId} does not exist on Sales Order ${so.id}.`);
      }
      if (itemMeta[req.itemId]?.maintainStock === false) continue;
      const pendingFulfilment = pendingStockFulfilment(req.itemId, soLine.qty);
      const previouslyBilled = alreadyBilledByItem.get(req.itemId) ?? 0;
      const staged = billedItems.filter((line) => line.itemId === req.itemId).reduce((sum, line) => sum + line.qty, 0);
      const stagedDirect = billedItems
        .filter((line) => line.itemId === req.itemId && line.warehouseQty !== undefined)
        .reduce((sum, line) => sum + line.qty, 0);
      if (req.qty + stagedDirect > pendingFulfilment) {
        return noOp(
          `Cannot bill ${req.qty} direct units of ${req.itemId}; only ${pendingFulfilment} units pending fulfilment.`
        );
      }
      if (req.qty + staged + previouslyBilled > soLine.qty) {
        return noOp(`Cannot bill more than the remaining unbilled quantity of ${req.itemId}.`);
      }

      const allocation = allocateStock(req.itemId, req.qty, req);
      if (typeof allocation === "string") return noOp(allocation);
      billedItems.push({ ...req, warehouseQty: allocation.warehouseQty, storeQty: allocation.storeQty });
    }
  }

  const isRegularSlipBilling = input.billingScope === "Slip" && Boolean(input.regularSlip && input.directItems?.length);
  const isIssuedSlipBilling = input.billingScope === "Slip" && !isDirect && !input.items?.length && !input.directItems?.length;
  // Use staged quantities: the selected slips or rows need not cover the whole order.
  const coversStockAndSlips = (billOrderBalance || isRegularSlipBilling || isIssuedSlipBilling) &&
    !nextDcs.some((dc) => dc.salesOrderId === so.id && dc.status !== "Cancelled" && dc.status !== "Returned" &&
      (hasUnbilledServices(dc) || dc.items.some((line) => line.qty - line.returnedQty - line.billedQty > 1e-8))) &&
    !nextSamples.some((sample) => sample.salesOrderId === so.id && sample.status !== "Returned" &&
      (hasUnbilledServices(sample) || sample.items.some((line) => line.qty - line.returnedQty - (line.finalOrderQty ?? 0) > 1e-8))) &&
    so.items.every((orderLine) => {
      if (itemMeta[orderLine.itemId]?.maintainStock === false) return true;
      const staged = billedItems.filter((line) => line.itemId === orderLine.itemId);
      const totalQty = staged.reduce((sum, line) => sum + line.qty, 0);
      const directQty = staged.reduce((sum, line) => sum + (line.warehouseQty !== undefined ? line.qty : 0), 0);
      return orderLine.qty - (alreadyBilledByItem.get(orderLine.itemId) ?? 0) - totalQty <= 1e-8 ||
        pendingStockFulfilment(orderLine.itemId, orderLine.qty, isIssuedSlipBilling || input.directItems !== undefined) - directQty <= 1e-8;
    });
  const lockServiceAmounts = billOrderBalance || coversStockAndSlips;

  const serviceAmounts = lockServiceAmounts ? undefined : input.serviceAmounts;
  for (const itemId of serviceIds) {
    const service = so.items.find((line) => line.itemId === itemId);
    if (!service || itemMeta[itemId]?.maintainStock !== false) return noOp(`Invalid service item ${itemId}.`);
    const previousAmount = alreadyBilledAmountByItem.get(itemId) ?? 0;
    const remaining = Math.max(0, Math.round((service.rate - previousAmount) * 100) / 100);
    if (serviceAmounts && !Object.hasOwn(serviceAmounts, itemId)) {
      return noOp(`Enter the billing amount for ${itemMeta[itemId]?.itemName ?? itemId}.`);
    }
    const amount = serviceAmounts?.[itemId] ?? remaining;
    if (!Number.isFinite(amount) || amount < 0 || amount > remaining + 1e-8 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
      return noOp(`Service billing for ${itemMeta[itemId]?.itemName ?? itemId} must be between 0 and ${remaining}.`);
    }
    billedItems.push({ itemId, itemName: itemMeta[itemId]?.itemName, qty: 1, rate: amount, nonStock: true });
  }

  const suppliedServices = input.services ?? input.regularSlip?.services;
  const services = billOrderBalance
    ? suppliedServices?.filter((service) => !serviceIdsFromSlips.has(service.itemId))
    : suppliedServices;
  if (input.regularSlip && !params.preview) {
    for (const itemId of directServiceIds) {
      const service = services?.find((entry) => entry.itemId === itemId);
      // Older order-balance slips can carry saved accessories in their allocation lines.
      if (!service && !(billOrderBalance && services !== undefined) &&
        !input.directItems?.some((item) => item.itemId === itemId)) continue;
      const error = getServiceAccessoryError(service, itemMeta[itemId]?.itemName ?? itemId);
      if (error) return noOp(error);
    }
  }
  for (const service of services ?? []) {
    if (!directServiceIds.has(service.itemId)) return noOp("Select the service before tagging accessories.");
    for (const accessory of service.accessories) {
      if (accessory.itemId.startsWith(`${DOCUMENT_ID_PREFIXES.mockItem}-`) || !itemMeta[accessory.itemId] || itemMeta[accessory.itemId].maintainStock === false) return noOp("Select a stocked accessory.");
      const { itemId, warehouseQty, storeQty } = accessory;
      const qty = warehouseQty + storeQty;
      if (validateUomQuantity(qty, itemUoms[itemId] ?? "PCS") ||
        [warehouseQty, storeQty].some((value) => !Number.isFinite(value) || value < 0 || (value !== 0 && validateUomQuantity(value, itemUoms[itemId] ?? "PCS")))) {
        return noOp("Enter a valid accessory stock allocation.");
      }
      const result = applyLocationStockDeduction(nextWh, nextSt, itemId, warehouseQty, storeQty);
      if (result.error) return noOp(result.error);
      nextWh = result.warehouseStock;
      nextSt = result.storeStock;
      accessoryDeductions.push({ itemId, qty, warehouseQty, storeQty, rate: 0 });
    }
  }
  // Preserve tagged accessories on historical orders for their first Express Bill.
  if (!services && billOrderBalance) {
    for (const itemId of directServiceIds) {
      if (alreadyBilledByItem.has(itemId)) continue;
      const service = so.items.find((line) => line.itemId === itemId);
      for (const [accessoryId, qty] of Object.entries(service?.accessoryQuantities ?? {})) {
        if (!itemMeta[accessoryId] || itemMeta[accessoryId].maintainStock === false ||
          validateUomQuantity(qty, itemUoms[accessoryId] ?? "PCS")) return noOp("Invalid saved accessory.");
        const allocation = allocateStock(accessoryId, qty, undefined, itemId);
        if (typeof allocation === "string") return noOp(allocation);
        accessoryDeductions.push({ ...allocation, rate: 0 });
      }
    }
  }

  if (input.regularSlip && input.regularSlip.lines.length !== allocationLines.length) {
    return noOp("The quantities to issue have changed. Review the Regular Slip again.");
  }

  const completesSalesOrder = coversStockAndSlips && so.items.every((line) => {
    if (itemMeta[line.itemId]?.maintainStock !== false) return true;
    const billedNow = billedItems.find((item) => item.nonStock && item.itemId === line.itemId)?.rate ?? 0;
    return Math.round((line.rate - (alreadyBilledAmountByItem.get(line.itemId) ?? 0) - billedNow) * 100) <= 0;
  });

  const foId = input.id ?? nextFinalOrderId(finalOrders);
  const foDate = input.date ?? new Date().toISOString().slice(0, 10);
  const { totalExGst, totalAmount } = getFinalOrderTotals(billedItems);

  const finalOrder: FinalOrderRecord = {
    id: foId,
    salesOrderId: so.id,
    quotationId: input.quotationId ?? so.quotationId ?? "",
    partyName: input.partyName || so.partyName,
    salesExecutive: input.salesExecutive || so.salesExecutive,
    date: foDate,
    status: input.status ?? "Draft",
    billingScope: input.billingScope,
    regularSlip: input.regularSlip && { id: input.regularSlip.id, lines: allocationLines, ...(services ? { services } : {}) },
    dcIds: uniqueDcIds.length > 0 ? uniqueDcIds : undefined,
    sampleIds: uniqueSampleIds.length > 0 ? uniqueSampleIds : undefined,
    items: billedItems,
    totalExGst,
    totalAmount,
  };

  return {
    finalOrder,
    deliveryChallans: nextDcs,
    samples: nextSamples,
    warehouseStock: nextWh,
    storeStock: nextSt,
    billedItems,
    accessoryDeductions,
    isDirect,
    allocationLines,
    directServiceIds: [...directServiceIds],
    lockServiceAmounts,
    completesSalesOrder,
  };
}
