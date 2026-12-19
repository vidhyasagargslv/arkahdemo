"use client";

import { createDefaultFacilities, type InventoryFacilities, type InventoryFacility } from "./inventory-facilities";
import * as React from "react";

import { BUDGET_USERS } from "@/lib/budget-users";
import type { Customer } from "@/lib/customers-data";
import type { Enquiry } from "@/lib/enquiries-data";
import type { Item } from "@/lib/items-data";
import type { Lead } from "@/lib/leads-data";
import type { Supplier } from "@/lib/suppliers-data";
import { generateEnquiryQuotation, quotationAccessoryQuantities, getQuotationSalesOrderItems, type Quotation } from "@/lib/quotations-data";
import {
  appendPurchaseOrderRemark,
  applyDcIssuance,
  applyDcReturn,
  applyGrnInward,
  applySalesOrderChange,
  buildPurchaseQueue,
  cancelGrn,
  cancelPurchaseQueueItems,
  createPurchaseOrderFromQueue,
  reconcilePurchaseList,
  saveGrnDraft,
  saveReconciliationDraft,
  submitGrn,
  submitPurchaseListSelection,
  submitReconciliation,
  updateOrCancelPurchaseOrder,
  type CreatePoInput,
  type GrnInput,
  type GrnRecord,
  type ProcurementAllocation,
  type ProcurementEditableRow,
  type ProcurementPoLineItem,
  type ProcurementPurchaseOrder,
  type ProcurementSalesOrder,
  type ProcurementState,
  type ProcurementSubmittedItem,
  type PurchaseQueueRow,
  type ReconciliationInput,
  type StockLedgerEntry,
  type StockReconciliationRecord,
} from "@/lib/procurement-engine";
import {
  applyLocationStockAddition,
  applyLocationStockDeduction,
  nextFinalOrderId,
  filterLifecycleRecords,
  canSalesReturnFinalOrder,
  returnableFinalOrderQty,
  returnableServiceAccessoryQty,
  returnServiceAccessories,
  getServiceAccessoryError,
  validateAndApplySampleConversion,
  validateAndPrepareFinalOrder,
  validateUomQuantity,
  type BudgetAllocationRecord,
  type BudgetRevisionEntry,
  type DeliveryChallanRecord,
  type ExpenseRecord,
  type FinalOrderLineItem,
  type FinalOrderRecord,
  type FinancialTransactionRecord,
  type FollowUpRecord,
  type MaterialMovementReturnRecord,
  type SalesOrderRecord,
  type RegularSlip,
  type SlipServiceItem,
  type SampleRecord,
} from "@/lib/sales-lifecycle-engine";

import {
  buildEmptyPersistedState,
  buildSeedPersistedState,
  CRM_STORAGE_KEY,
  getFulfilledQtyByItem,
  INITIAL_FINAL_ORDERS,
  parsePersistedState,
  removeLegacySampleRecords,
  serializePersistedState,
  type PersistedActivityItem,
  type PersistedNotification,
  type PersistedCrmState,
} from "@/lib/crm-persistence";
import { DOCUMENT_ID_PREFIXES, formatDate, nextDocumentId } from "@/lib/format";

type FinalOrderInput = Omit<Parameters<typeof validateAndPrepareFinalOrder>[0]["input"], "id">;

export type PurchaseOrderLineItem = ProcurementPoLineItem;
export type PurchaseOrderRecord = ProcurementPurchaseOrder;
export type SubmittedPurchaseListItem = ProcurementSubmittedItem;

export {
  buildSeedPersistedState,
  CRM_STORAGE_KEY,
  getFulfilledQtyByItem,
  parsePersistedState,
  serializePersistedState,
  type PersistedCrmState,
  INITIAL_FINAL_ORDERS,
};

function isMockItem(item: Item) {
  return item.id.startsWith(`${DOCUMENT_ID_PREFIXES.mockItem}-`);
}

function reconcileStockDemand(
  state: ProcurementState,
  items: Item[],
  orders: SalesOrderRecord[],
  quotes: Quotation[],
  finalOrders: FinalOrderRecord[],
): ProcurementState {
  const catalog = new Map(items.map((item) => [item.id, item]));
  const isStock = (id: string) => catalog.get(id)?.maintainStock !== false;
  const salesOrders = state.salesOrders.map((order) => {
    const lines = order.items.filter((line) => isStock(line.itemId) && line.orderedQty > 0)
      .map((line) => ({ ...line, accessoryQty: 0 }));
    if (order.status !== "Confirmed") return { ...order, items: lines };
    const salesOrder = orders.find((record) => record.id === order.id);
    if (!salesOrder) return { ...order, items: lines };
    const quote = quotes.find((record) => record.id === salesOrder.quotationId);
    const quoteLines = quote ? getQuotationSalesOrderItems(quote) : [];
    const billed = new Set(finalOrders.filter((fo) => fo.salesOrderId === order.id)
      .flatMap((fo) => (fo.items ?? []).map((line) => line.itemId)));
    for (const parent of salesOrder.items) {
      if (isStock(parent.itemId) || billed.has(parent.itemId)) continue;
      const tags = parent.accessoryQuantities ?? quotationAccessoryQuantities(
        quoteLines.find((line) => line.id === parent.id && line.itemId === parent.itemId) ??
        quoteLines.find((line) => line.itemId === parent.itemId)
      );
      for (const [id, qty] of Object.entries(tags ?? {})) {
        const accessory = catalog.get(id);
        if (!accessory || !isStock(id) || !Number.isFinite(qty) || qty <= 0) continue;
        const line = lines.find((candidate) => candidate.itemId === id);
        if (line) line.accessoryQty += qty;
        else lines.push({
          itemId: id,
          itemCode: accessory.itemCode,
          itemName: accessory.itemName,
          orderedQty: 0,
          deliveredQty: 0,
          accessoryQty: qty,
        });
      }
    }
    return { ...order, items: lines };
  });

  return reconcilePurchaseList({
    ...state,
    salesOrders,
    editableRows: state.editableRows.filter((row) => isStock(row.itemId)),
  });
}

function nonStockBuyingError(lines: { itemId: string; excluded?: boolean }[], items: Item[]) {
  const invalid = lines.find((line) =>
    !line.excluded && items.some((item) => item.id === line.itemId && item.maintainStock === false)
  );
  if (!invalid) return undefined;
  const name = items.find((item) => item.id === invalid.itemId)?.itemName ?? invalid.itemId;
  return `${name} is a non-stock item and cannot be purchased or received into inventory.`;
}

const defaultFacilities = createDefaultFacilities();

const STORAGE_KEY = CRM_STORAGE_KEY;


export type {
  BudgetAllocationRecord,
  BudgetRevisionEntry,
  DeliveryChallanRecord,
  ExpenseRecord,
  FinalOrderLineItem,
  FinalOrderRecord,
  FinancialTransactionRecord,
  FollowUpRecord,
  MaterialMovementReturnRecord,
  SalesOrderRecord,
  SampleRecord,
};

export type StoreActivityItem = PersistedActivityItem;

export type AppNotification = PersistedNotification;


interface CrmStoreContextValue {
  facilities: InventoryFacilities;
  saveFacility: (facility: InventoryFacility) => void;
  /** True after the first localStorage hydrate pass completes. */
  hydrated: boolean;
  leads: Lead[];
  customers: Customer[];
  suppliers: Supplier[];
  enquiries: Enquiry[];
  quotations: Quotation[];
  salesOrders: SalesOrderRecord[];
  deliveryChallans: DeliveryChallanRecord[];
  samples: SampleRecord[];
  financialTransactions: FinancialTransactionRecord[];
  followUps: FollowUpRecord[];
  items: Item[];
  stockItems: Item[];
  mockItems: Item[];
  finalOrders: FinalOrderRecord[];
  stockByItem: Record<string, number>;
  warehouseStockByItem: Record<string, number>;
  storeStockByItem: Record<string, number>;
  editablePurchaseList: ProcurementEditableRow[];
  purchaseQueue: PurchaseQueueRow[];
  purchaseOrders: PurchaseOrderRecord[];
  poAllocations: ProcurementAllocation[];
  grns: GrnRecord[];
  reconciliations: StockReconciliationRecord[];
  stockLedger: StockLedgerEntry[];
  budgetAllocations: BudgetAllocationRecord[];
  expenses: ExpenseRecord[];
  submittedPurchaseList: SubmittedPurchaseListItem[];
  notifications: AppNotification[];
  activitiesByRecord: Record<string, StoreActivityItem[]>;
  saveLead: (lead: Omit<Lead, "id">, existingId?: string) => Lead;
  saveCustomer: (
    customer: Omit<Customer, "id">,
    existingId?: string,
    fromLeadId?: string
  ) => Customer;
  saveSupplier: (
    supplier: Omit<Supplier, "id">,
    existingId?: string
  ) => Supplier;
  saveEnquiry: (enquiry: Omit<Enquiry, "id">, existingId?: string) => Enquiry;
  saveQuotation: (
    quotation: Omit<Quotation, "id">,
    existingId?: string
  ) => Quotation;
  saveSalesOrder: (
    so: Omit<SalesOrderRecord, "id">,
    existingId?: string
  ) => SalesOrderRecord;
  createDeliveryChallan: (input: {
    salesOrderId: string;
    partyName: string;
    date: string;
    remarks?: string;
    services?: SlipServiceItem[];
    items: {
      itemId: string;
      warehouseQty: number;
      storeQty: number;
      rate?: number;
    }[];
  }) => { dc: DeliveryChallanRecord | null; error?: string };
  updateSlipPaymentStatus: (
    type: "DC Slip" | "Sample Slip",
    id: string,
    paymentStatus: "Paid" | "Partial" | "Unpaid"
  ) => void;
  returnDeliveryChallanItems: (input: {
    dcId: string;
    date: string;
    remarks?: string;
    salesReturn?: boolean;
    items: {
      itemId: string;
      warehouseQty: number;
      storeQty: number;
    }[];
  }) => { error?: string };
  returnItemsAcrossSources: (input: {
    type: "Sales Return" | "Material Return";
    date: string;
    remarks?: string;
    allocations: {
      sourceType: "DC" | "Sample" | "Final Order";
      sourceId: string;
      itemId: string;
      warehouseQty: number;
      storeQty: number;
    }[];
  }) => { error?: string };
  reviseDeliveryChallan: (input: {
    dcId: string;
    date?: string;
    remarks?: string;
    items: {
      itemId: string;
      warehouseQty: number;
      storeQty: number;
    }[];
  }) => { error?: string };
  previewFinalOrder: (input: FinalOrderInput) => {
    lines: RegularSlip["lines"];
    billedItems: FinalOrderLineItem[];
    directServiceIds: string[];
    lockServiceAmounts: boolean;
    error?: string;
  };
  createFinalOrderFromDcs: (input: FinalOrderInput) => {
    finalOrder: FinalOrderRecord | null;
    salesOrderSubmitted: boolean;
    error?: string;
  };
  createSample: (input: {
    salesOrderId?: string;
    partyName: string;
    salesExecutive?: string;
    issueDate: string;
    expectedReturnDate: string;
    paymentStatus?: "Paid" | "Partial" | "Unpaid";
    remarks?: string;
    services?: SlipServiceItem[];
    items: {
      itemId: string;
      warehouseQty: number;
      storeQty: number;
      rate?: number;
    }[];
  }) => { sample: SampleRecord | null; error?: string };
  returnSampleItems: (input: {
    sampleId: string;
    date: string;
    remarks?: string;
    items: {
      itemId: string;
      warehouseQty: number;
      storeQty: number;
    }[];
  }) => { error?: string };
  convertSampleToSale: (input: {
    sampleId: string;
    salesOrderId: string;
    items: { itemId: string; qty: number }[];
  }) => { error?: string };
  recordFinancialTransaction: (
    tx: Omit<FinancialTransactionRecord, "id">,
    pendingCreditNoteId?: string
  ) => { transaction: FinancialTransactionRecord | null; error?: string };
  finalizeFinancialAdjustment: (txId: string) => void;
  addFollowUp: (fu: Omit<FollowUpRecord, "id">) => FollowUpRecord;
  completeFollowUp: (id: string) => void;
  saveItem: (
    item: Omit<Item, "id">,
    existingId?: string,
    mock?: boolean,
    convertedFromMockId?: string
  ) => Item;
  priceListLastUpdated: string;
  updateItemDlp: (itemId: string, newDlp: number) => { error?: string };
  bulkUpdateItemDlps: (
    updates: { itemId: string; dlp: number }[]
  ) => { updatedCount: number };
  addFinalOrder: (
    fo: Omit<FinalOrderRecord, "id" | "date" | "status">
  ) => FinalOrderRecord;
  updateFinalOrderTallyInvoice: (id: string, tallyInvoiceId: string, tallyInvoiceDate?: string) => boolean;
  submitFinalOrder: (id: string) => void;
  updateEditablePurchaseListRow: (
    id: string,
    patch: Partial<ProcurementEditableRow>
  ) => void;
  addManualPurchaseListRow: (nowLabel: string) => void;
  removeEditablePurchaseListRow: (id: string) => void;
  submitPurchaseListSelectionAction: (
    selectedIds: string[],
    submittedAt: string,
    idempotencyKey?: string
  ) => {
    batchId: string | null;
    error?: string;
  };
  createPurchaseOrderFromQueueAction: (input: CreatePoInput) => {
    po: PurchaseOrderRecord | null;
    error?: string;
  };
  cancelPurchaseQueueItemsAction: (queueKeys: string[]) => {
    cancelledCount: number;
    error?: string;
  };
  updatePurchaseOrder: (
    id: string,
    patch: Partial<PurchaseOrderRecord>
  ) => { error?: string };
  addPurchaseOrderRemarkAction: (
    poId: string,
    text: string,
    createdAt?: string,
    createdBy?: string
  ) => { error?: string };
  recordGrnInward: (itemId: string, qty: number) => void;
  saveGrnDraftAction: (input: GrnInput) => {
    grn: GrnRecord | null;
    error?: string;
  };
  submitGrnAction: (input: GrnInput) => {
    grn: GrnRecord | null;
    error?: string;
  };
  cancelGrnAction: (grnId: string) => { error?: string };
  saveReconciliationDraftAction: (input: ReconciliationInput) => {
    reconciliation: StockReconciliationRecord | null;
    error?: string;
  };
  submitReconciliationAction: (input: ReconciliationInput) => {
    reconciliation: StockReconciliationRecord | null;
    systemQtyChanged?: boolean;
    error?: string;
  };
  allocateUserBudget: (userId: string, amount: number, date: string) => { error?: string };
  recordUserExpense: (userId: string, input: Pick<ExpenseRecord, "date" | "category" | "amount" | "remarks">) => { error?: string };
  saveBudgetAllocation: (input: {
    salesOrderId: string;
    customerName: string;
    salesExecutive: string;
    allocatedBudget: number;
    allocationDate: string;
    remarks?: string;
  }) => { budget: BudgetAllocationRecord | null; error?: string };
  reviseBudgetAllocation: (
    budgetId: string,
    newAmount: number,
    reason: string,
    revisedBy?: string
  ) => { error?: string };
  saveExpense: (input: {
    id?: string;
    salesOrderId: string;
    quotationId?: string;
    enquiryId?: string;
    date: string;
    category: string;
    amount: number;
    remarks: string;
  }) => { expense: ExpenseRecord | null; error?: string };
  cancelExpense: (expenseId: string) => void;
  markSaleExpensePaid: (expenseId: string) => { error?: string };
  resetDemoData: () => boolean;
  recordSalesOrderChange: (so: ProcurementSalesOrder) => void;
  recordDcIssuance: (soId: string, itemId: string, qty: number) => void;
  recordDcReturn: (soId: string, itemId: string, qty: number) => void;
  addNotification: (
    notification: Omit<AppNotification, "id" | "read">
  ) => void;
  markAllNotificationsRead: () => void;
  toggleNotificationRead: (id: string) => void;
  deleteNotification: (id: string) => void;
  addActivity: (recordId: string, item: StoreActivityItem) => void;
  recordLifecycleActivity: (
    recordId: string,
    stage: NonNullable<StoreActivityItem["stage"]>,
    action?: string,
    note?: string
  ) => void;
  updateActivityOutcome: (
    recordId: string,
    activityId: string,
    outcome: "Success" | "Failure"
  ) => void;
}

const CrmStoreContext = React.createContext<CrmStoreContextValue | null>(null);

// Keep the next snapshot available to mutations in the same React batch.
function useStoreState<T>(initial: T | (() => T)) {
  const [value, setValue] = React.useState<T>(initial);
  const current = React.useRef(value);
  const commit = React.useCallback((update: T | ((previous: T) => T)) => {
    const next = typeof update === "function"
      ? (update as (previous: T) => T)(current.current)
      : update;
    current.current = next;
    setValue(next);
  }, []);
  return [value, commit, current] as const;
}

export function CrmStoreProvider({ children }: { children: React.ReactNode }) {
  const [leads, setLeads, leadsRef] = useStoreState<Lead[]>([]);
  const [customers, setCustomers, customersRef] =
    useStoreState<Customer[]>([]);
  const [enquiries, setEnquiries, enquiriesRef] =
    useStoreState<Enquiry[]>([]);
  const [finalOrders, setFinalOrders, finalOrdersRef] = useStoreState<FinalOrderRecord[]>([]);
  const [procurementState, setProcurementState, procurementStateRef] =
    useStoreState<ProcurementState>(() => buildEmptyPersistedState().procurementState);
  const [budgetAllocations, setBudgetAllocations, budgetAllocationsRef] = useStoreState<
    BudgetAllocationRecord[]
  >([]);
  const [expenses, setExpenses, expensesRef] =
    useStoreState<ExpenseRecord[]>([]);
  const [salesOrders, setSalesOrders, salesOrdersRef] = useStoreState<SalesOrderRecord[]>([]);
  const [deliveryChallans, setDeliveryChallans, deliveryChallansRef] = useStoreState<
    DeliveryChallanRecord[]
  >([]);
  const [samples, setSamples, samplesRef] = useStoreState<SampleRecord[]>([]);
  const [financialTransactions, setFinancialTransactions, financialTransactionsRef] =
    useStoreState<FinancialTransactionRecord[]>([]);
  const [followUps, setFollowUps] = React.useState<FollowUpRecord[]>([]);
  const [hydrated, setHydrated] = React.useState(false);
  const [quotations, setQuotations, quotationsRef] = useStoreState<Quotation[]>([]);
  const [items, setItems, itemsRef] = useStoreState<Item[]>([]);
  const stockItems = React.useMemo(() => items.filter((item) => !isMockItem(item)), [items]);
  const mockItems = React.useMemo(() => items.filter(isMockItem), [items]);
  const [suppliers, setSuppliers, suppliersRef] = useStoreState<Supplier[]>([]);
  const [priceListLastUpdated, setPriceListLastUpdated] = React.useState("");
  const [notifications, setNotifications] = React.useState<AppNotification[]>([]);
  const [activitiesByRecord, setActivitiesByRecord] = React.useState<
    Record<string, StoreActivityItem[]>
  >({});

  const saveLead = React.useCallback(
    (data: Omit<Lead, "id">, existingId?: string): Lead => {
      const records = leadsRef.current;
      const existing = records.find((record) => record.id === existingId);
      const savedLead: Lead = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.lead,
          records.map((record) => record.id)
        ),
      };
      setLeads(existing
        ? records.map((record) => record.id === existing.id ? savedLead : record)
        : [savedLead, ...records]
      );

      // Sync to linked Customer if this lead is converted
      if (savedLead.customerId) {
        setCustomers((prev) =>
          prev.map((cust) =>
            cust.id === savedLead.customerId
              ? {
                ...cust,
                name: savedLead.name,
                mobile: savedLead.mobile,
                entityType: savedLead.type,
                executive: savedLead.tagExecutive,
                backupExecutive: savedLead.backupExecutive,
                address: savedLead.address,
                type: savedLead.registrationType,
                gstin: savedLead.gstin,
                billingAddress: savedLead.billingAddress,
                shippingAddress: savedLead.shippingAddress,
              }
              : cust
          )
        );
      }

      return savedLead;
    },
    [leadsRef, setLeads, setCustomers]
  );

  const saveCustomer = React.useCallback(
    (
      data: Omit<Customer, "id">,
      existingId?: string,
      fromLeadId?: string
    ): Customer => {
      const records = customersRef.current;
      const existing = records.find((record) => record.id === existingId);
      const sourceLead = fromLeadId
        ? leadsRef.current.find((lead) => lead.id === fromLeadId)
        : undefined;
      const savedCustomer: Customer = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.customer,
          records.map((record) => record.id)
        ),
        leadId: fromLeadId ?? data.leadId ?? existing?.leadId,
      };
      setCustomers(existing
        ? records.map((record) => record.id === existing.id ? savedCustomer : record)
        : [savedCustomer, ...records]
      );

      const linkedLeadId = savedCustomer.leadId;
      if (linkedLeadId) {
        setLeads((prev) =>
          prev.map((lead) =>
            lead.id === linkedLeadId
              ? {
                ...lead,
                name: savedCustomer.name,
                mobile: savedCustomer.mobile,
                type: savedCustomer.entityType,
                tagExecutive: savedCustomer.executive,
                backupExecutive: savedCustomer.backupExecutive,
                address: savedCustomer.address,
                registrationType: savedCustomer.type,
                gstin: savedCustomer.gstin,
                billingAddress: savedCustomer.billingAddress,
                shippingAddress: savedCustomer.shippingAddress,
                status: "Converted",
                customerId: savedCustomer.id,
              }
              : lead
          )
        );
      }

      if (sourceLead) {
        setQuotations((prev) =>
          prev.map((quotation) =>
            quotation.status === "Draft" &&
            quotation.partyName === sourceLead.name
              ? { ...quotation, partyName: savedCustomer.name }
              : quotation
          )
        );
      }

      return savedCustomer;
    },
    [customersRef, leadsRef, setCustomers, setLeads, setQuotations]
  );

  const saveSupplier = React.useCallback(
    (data: Omit<Supplier, "id">, existingId?: string): Supplier => {
      const records = suppliersRef.current;
      const existing = records.find((record) => record.id === existingId);
      const savedSupplier: Supplier = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.supplier,
          records.map((record) => record.id)
        ),
      };
      setSuppliers(existing
        ? records.map((record) => record.id === existing.id ? savedSupplier : record)
        : [savedSupplier, ...records]
      );

      return savedSupplier;
    },
    [suppliersRef, setSuppliers]
  );

  const saveEnquiry = React.useCallback(
    (data: Omit<Enquiry, "id">, existingId?: string): Enquiry => {
      const records = enquiriesRef.current;
      const existing = records.find((record) => record.id === existingId);
      const savedEnquiry: Enquiry = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.enquiry,
          records.map((record) => record.id)
        ),
      };
      setEnquiries(existing
        ? records.map((record) => record.id === existing.id ? savedEnquiry : record)
        : [savedEnquiry, ...records]
      );

      if (savedEnquiry.status === "Submitted" && existing?.status !== "Submitted") {
        setQuotations((prev) => generateEnquiryQuotation(savedEnquiry, prev));
      }

      return savedEnquiry;
    },
    [enquiriesRef, setEnquiries, setQuotations]
  );

  const saveItem = React.useCallback(
    (
      data: Omit<Item, "id">,
      existingId?: string,
      mock = false,
      convertedFromMockId?: string
    ): Item => {
      const records = itemsRef.current;
      const existing = records.find((record) => record.id === existingId);
      const savedItem: Item = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          mock ? DOCUMENT_ID_PREFIXES.mockItem : DOCUMENT_ID_PREFIXES.item,
          records.map((record) => record.id)
        ),
      };
      setItems(existing
        ? records.map((record) => record.id === existing.id ? savedItem : record)
        : [savedItem, ...records]
      );

      if (!mock && convertedFromMockId) {
        setQuotations((prev) =>
          prev.map((quotation) =>
            quotation.status === "Draft"
              ? {
                  ...quotation,
                  items: quotation.items?.map((line) =>
                    line.itemId === convertedFromMockId
                      ? { ...line, itemId: savedItem.id }
                      : line
                  ),
                }
              : quotation
          )
        );
      }

      if (existing?.maintainStock !== savedItem.maintainStock) {
        setProcurementState((prev) => reconcileStockDemand(
          prev, itemsRef.current, salesOrdersRef.current, quotationsRef.current, finalOrdersRef.current
        ));
      }
      return savedItem;
    },
    [itemsRef, setItems, setQuotations]
  );

  const formatPriceListTimestamp = () => {
    const now = new Date();
    const day = String(now.getDate()).padStart(2, "0");
    const month = now.toLocaleString("en-GB", { month: "short" });
    const year = now.getFullYear();
    const hours24 = now.getHours();
    const period = hours24 >= 12 ? "PM" : "AM";
    const hours12 = String(hours24 % 12 || 12).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    return `${day} ${month} ${year}, ${hours12}:${minutes} ${period}`;
  };

  const updateItemDlp = React.useCallback(
    (itemId: string, newDlp: number): { error?: string } => {
      if (!Number.isFinite(newDlp) || newDlp <= 0) {
        return { error: "DLP must be greater than zero." };
      }
      if (!itemsRef.current.some((item) => item.id === itemId && !isMockItem(item))) {
        return { error: "Stock item not found." };
      }
      const ts = formatPriceListTimestamp();
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                previousDlp: item.dlp,
                dlp: newDlp,
                dlpUpdatedAt: ts,
              }
            : item
        )
      );
      setPriceListLastUpdated(ts);
      return {};
    },
    [itemsRef, setItems]
  );

  const bulkUpdateItemDlps = React.useCallback(
    (updates: { itemId: string; dlp: number }[]): { updatedCount: number } => {
      const stockIds = new Set(
        itemsRef.current.filter((item) => !isMockItem(item)).map((item) => item.id)
      );
      const validMap = new Map<string, number>();
      for (const u of updates) {
        if (stockIds.has(u.itemId) && Number.isFinite(u.dlp) && u.dlp > 0) {
          validMap.set(u.itemId, u.dlp);
        }
      }
      if (validMap.size === 0) return { updatedCount: 0 };
      const ts = formatPriceListTimestamp();
      setItems((prev) =>
        prev.map((item) => {
          const nextDlp = validMap.get(item.id);
          if (nextDlp === undefined) return item;
          return {
            ...item,
            previousDlp: item.dlp,
            dlp: nextDlp,
            dlpUpdatedAt: ts,
          };
        })
      );
      setPriceListLastUpdated(ts);
      return { updatedCount: validMap.size };
    },
    [itemsRef, setItems]
  );

  const addNotification = React.useCallback(
    (data: Omit<AppNotification, "id" | "read">) => {
      setNotifications((prev) => [
        {
          ...data,
          id: `notif-${crypto.randomUUID()}`,
          read: false,
        },
        ...prev,
      ]);
    },
    []
  );

  const markAllNotificationsRead = React.useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const toggleNotificationRead = React.useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  }, []);

  const deleteNotification = React.useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const addActivity = React.useCallback(
    (recordId: string, item: StoreActivityItem) => {
      setActivitiesByRecord((prev) => {
        const existing = prev[recordId] ?? [];
        const next = [item, ...existing].sort(
          (a, b) => b.timestampMs - a.timestampMs
        );
        return { ...prev, [recordId]: next };
      });
    },
    []
  );

  const recordLifecycleActivity = React.useCallback(
    (
      recordId: string,
      stage: NonNullable<StoreActivityItem["stage"]>,
      action = "submitted",
      note?: string
    ) => {
      const timestampMs = Date.now();
      const timestamp = new Date(timestampMs);
      const actionKey = action.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const activityId = `act-system-${recordId}-${actionKey}`;
      const activity: StoreActivityItem = {
        id: activityId,
        author: "System",
        stage,
        action,
        dateLabel: formatDate(timestamp),
        timeLabel: timestamp.toLocaleTimeString(undefined, {
          timeStyle: "short",
        }),
        timestampMs,
        note: note ?? `${recordId} ${action} automatically.`,
      };

      setActivitiesByRecord((prev) => {
        const existing = prev[recordId] ?? [];
        if (existing.some((item) => item.id === activityId)) return prev;
        return {
          ...prev,
          [recordId]: [activity, ...existing].sort(
            (a, b) => b.timestampMs - a.timestampMs
          ),
        };
      });
    },
    []
  );

  const updateActivityOutcome = React.useCallback(
    (recordId: string, activityId: string, outcome: "Success" | "Failure") => {
      setActivitiesByRecord((prev) => ({
        ...prev,
        [recordId]: (prev[recordId] ?? []).map((item) =>
          item.id === activityId ? { ...item, outcome } : item
        ),
      }));
      setNotifications((prev) =>
        prev.filter((n) => n.activityId !== activityId)
      );
    },
    []
  );

  const updateEditablePurchaseListRow = React.useCallback(
    (id: string, patch: Partial<ProcurementEditableRow>) => {
      setProcurementState((prev) => {
        const updatedRows = prev.editableRows.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        );
        return reconcilePurchaseList({ ...prev, editableRows: updatedRows });
      });
    },
    []
  );

  const addManualPurchaseListRow = React.useCallback((nowLabel: string) => {
    setProcurementState((prev) => {
      const id = `PL-${String(prev.nextRowSeq).padStart(3, "0")}`;
      const newRow: ProcurementEditableRow = {
        id,
        itemId: "",
        itemCode: "—",
        itemName: "",
        outstandingSoQty: 0,
        availableStock: 0,
        requiredQty: 0,
        orderQty: "1",
        orderQtyManuallyEdited: true,
        supplier: "",
        plant: "",
        createdBy: "Manual",
        customerExecutive: "—",
        sourceType: "Manual",
        createdAt: nowLabel,
        updatedAt: nowLabel,
      };
      return {
        ...prev,
        editableRows: [...prev.editableRows, newRow],
        nextRowSeq: prev.nextRowSeq + 1,
      };
    });
  }, []);

  const removeEditablePurchaseListRow = React.useCallback((id: string) => {
    setProcurementState((prev) => ({
      ...prev,
      editableRows: prev.editableRows.filter((r) => r.id !== id),
    }));
  }, []);

  const submitPurchaseListSelectionAction = React.useCallback(
    (selectedIds: string[], submittedAt: string, idempotencyKey?: string) => {
      const result = submitPurchaseListSelection(
        procurementStateRef.current,
        selectedIds,
        submittedAt,
        idempotencyKey
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return {
        batchId: result.batchId,
        error: result.error,
      };
    },
    []
  );

  const createPurchaseOrderFromQueueAction = React.useCallback(
    (input: CreatePoInput) => {
      const error = nonStockBuyingError(input.lines, itemsRef.current);
      if (error) return { po: null, error };
      const result = createPurchaseOrderFromQueue(
        procurementStateRef.current,
        input
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return {
        po: result.po,
        error: result.error,
      };
    },
    []
  );

  const cancelPurchaseQueueItemsAction = React.useCallback(
    (queueKeys: string[]) => {
      const result = cancelPurchaseQueueItems(
        procurementStateRef.current,
        queueKeys
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return {
        cancelledCount: result.cancelledCount,
        error: result.error,
      };
    },
    []
  );

  const addFinalOrder = React.useCallback(
    (fo: Omit<FinalOrderRecord, "id" | "date" | "status">): FinalOrderRecord => {
      const nextId = nextDocumentId(
        DOCUMENT_ID_PREFIXES.finalOrder,
        finalOrdersRef.current.map((record) => record.id)
      );
      const record: FinalOrderRecord = {
        ...fo,
        id: nextId,
        createdAt: new Date().toISOString(),
        date: new Date().toISOString().slice(0, 10),
        status: "Draft",
      };
      setFinalOrders((prev) => [record, ...prev]);
      recordLifecycleActivity(record.id, "Final Order", "drafted");
      return record;
    },
    [finalOrdersRef, setFinalOrders, recordLifecycleActivity]
  );

  const updateFinalOrderTallyInvoice = React.useCallback(
    (id: string, tallyInvoiceId: string, tallyInvoiceDate?: string) => {
      const order = finalOrdersRef.current.find((fo) => fo.id === id);
      if (!order || order.status !== "Draft") return false;
      setFinalOrders((prev) =>
        prev.map((fo) =>
          fo.id === id
            ? { ...fo, tallyInvoiceId, tallyInvoiceDate: tallyInvoiceDate ?? fo.tallyInvoiceDate }
            : fo
        )
      );
      return true;
    },
    [finalOrdersRef, setFinalOrders]
  );

  const submitFinalOrder = React.useCallback((id: string) => {
    const record = finalOrdersRef.current.find((fo) => fo.id === id);
    if (!record || record.status !== "Draft") return;
    setFinalOrders((prev) =>
      prev.map((fo) => (fo.id === id ? { ...fo, status: "Submitted" } : fo))
    );
    const sourceReferences = [
      ...(record.dcIds ?? []).map((sourceId) => `DC ${sourceId}`),
      ...(record.sampleIds ?? []).map((sourceId) => `Sample ${sourceId}`),
    ];
    const sourceDescription = sourceReferences.length
      ? `Submitted from ${sourceReferences.join(", ")}.`
      : `Submitted directly from Sales Order ${record.salesOrderId}.`;
    const invoiceDescription = record.tallyInvoiceId
      ? ` Tally Invoice: ${record.tallyInvoiceId}.`
      : "";
    recordLifecycleActivity(
      record.id,
      "Final Order",
      "submitted",
      `${record.id} ${sourceDescription}${invoiceDescription}`
    );
  }, [finalOrdersRef, recordLifecycleActivity]);

  const updatePurchaseOrder = React.useCallback(
    (id: string, patch: Partial<PurchaseOrderRecord>) => {
      const existing = procurementStateRef.current.purchaseOrders.find((po) => po.id === id);
      if (existing?.status === "Draft" && patch.status !== "Cancelled") {
        const error = nonStockBuyingError(patch.items ?? existing.items, itemsRef.current);
        if (error) return { error };
      }
      const result = updateOrCancelPurchaseOrder(
        procurementStateRef.current,
        id,
        patch
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return { error: result.error };
    },
    []
  );

  const addPurchaseOrderRemarkAction = React.useCallback(
    (
      poId: string,
      text: string,
      createdAt = new Date().toISOString().slice(0, 10),
      createdBy = "Purchase Manager"
    ) => {
      const result = appendPurchaseOrderRemark(
        procurementStateRef.current,
        poId,
        text,
        createdAt,
        createdBy
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return { error: result.error };
    },
    []
  );

  const recordGrnInward = React.useCallback((itemId: string, qty: number) => {
    setProcurementState((prev) => applyGrnInward(prev, itemId, qty));
  }, []);

  const saveGrnDraftAction = React.useCallback((input: GrnInput) => {
    const error = nonStockBuyingError(input.items, itemsRef.current);
    if (error) return { grn: null, error };
    const result = saveGrnDraft(procurementStateRef.current, input);
    if (!result.error) {
      setProcurementState(result.state);
    }
    return { grn: result.grn, error: result.error };
  }, []);

  const submitGrnAction = React.useCallback((input: GrnInput) => {
    const error = nonStockBuyingError(input.items, itemsRef.current);
    if (error) return { grn: null, error };
    const result = submitGrn(procurementStateRef.current, input);
    if (!result.error) {
      setProcurementState(result.state);
    }
    return { grn: result.grn, error: result.error };
  }, []);

  const cancelGrnAction = React.useCallback((grnId: string) => {
    const result = cancelGrn(procurementStateRef.current, grnId);
    if (!result.error) {
      setProcurementState(result.state);
    }
    return { error: result.error };
  }, []);

  const saveReconciliationDraftAction = React.useCallback(
    (input: ReconciliationInput) => {
      if (input.items.some((line) => itemsRef.current.some(
        (item) => item.id === line.itemId && item.maintainStock === false
      ))) {
        return { reconciliation: null, error: "Remove non-stock items before reconciling inventory." };
      }
      const result = saveReconciliationDraft(
        procurementStateRef.current,
        input
      );
      if (!result.error) {
        setProcurementState(result.state);
      }
      return {
        reconciliation: result.reconciliation,
        error: result.error,
      };
    },
    []
  );

  const submitReconciliationAction = React.useCallback(
    (input: ReconciliationInput) => {
      if (input.items.some((line) => itemsRef.current.some(
        (item) => item.id === line.itemId && item.maintainStock === false
      ))) {
        return { reconciliation: null, error: "Remove non-stock items before reconciling inventory." };
      }
      const result = submitReconciliation(procurementStateRef.current, input);
      if (!result.error) {
        setProcurementState(result.state);
      }
      return {
        reconciliation: result.reconciliation,
        systemQtyChanged: result.systemQtyChanged,
        error: result.error,
      };
    },
    []
  );

  const recordSalesOrderChange = React.useCallback(
    (so: ProcurementSalesOrder) => {
      setProcurementState((prev) => applySalesOrderChange(prev, so));
    },
    []
  );

  const recordDcIssuance = React.useCallback(
    (soId: string, itemId: string, qty: number) => {
      setProcurementState((prev) => applyDcIssuance(prev, soId, itemId, qty));
    },
    []
  );

  const recordDcReturn = React.useCallback(
    (soId: string, itemId: string, qty: number) => {
      setProcurementState((prev) => applyDcReturn(prev, soId, itemId, qty));
    },
    []
  );

  const saveSalesOrder = React.useCallback(
    (data: Omit<SalesOrderRecord, "id">, existingId?: string): SalesOrderRecord => {
      const orders = salesOrdersRef.current;
      const existing = orders.find((order) => order.id === existingId);
      const finalSaved: SalesOrderRecord = {
        ...data,
        id: existing?.id ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.salesOrder,
          orders.map((order) => order.id)
        ),
      };
      setSalesOrders(existing
        ? orders.map((order) => order.id === existing.id ? finalSaved : order)
        : [finalSaved, ...orders]
      );
      setProcurementState((prev) => {
        const existingProc = prev.salesOrders.find((s) => s.id === finalSaved.id);
        const procStatus: ProcurementSalesOrder["status"] =
          finalSaved.status === "Confirmed" ||
          finalSaved.status === "Submitted" ||
          finalSaved.status === "Closed"
            ? "Confirmed"
            : finalSaved.status === "Cancelled"
            ? "Cancelled"
            : "Draft";
        const procSo: ProcurementSalesOrder = {
          id: finalSaved.id,
          customerExecutive: `${finalSaved.partyName} · ${finalSaved.salesExecutive}`,
          status: procStatus,
          items: finalSaved.items.filter((line) => items.find((item) => item.id === line.itemId)?.maintainStock !== false).map((line) => {
            const itemObj = items.find((it) => it.id === line.itemId);
            const prevLine = existingProc?.items.find((p) => p.itemId === line.itemId);
            return {
              itemId: line.itemId,
              itemCode: itemObj?.itemCode ?? line.itemId,
              itemName: itemObj?.itemName ?? line.itemId,
              orderedQty: line.qty,
              deliveredQty: prevLine?.deliveredQty ?? 0,
            };
          }),
        };
        return reconcileStockDemand(
          applySalesOrderChange(prev, procSo), itemsRef.current,
          salesOrdersRef.current, quotationsRef.current, finalOrdersRef.current
        );
      });
      return finalSaved;
    },
    [items]
  );

  const scheduleSlipFollowUp = React.useCallback(
    (salesOrderId: string | undefined, dueDate: string, title: string) => {
      if (!salesOrderId || !dueDate) return;
      const due = new Date(`${dueDate}T00:00:00`);
      if (!Number.isFinite(due.getTime())) return;

      const activityId = `act-slip-follow-up-${crypto.randomUUID()}`;
      const dateLabel = formatDate(due);
      addActivity(salesOrderId, {
        id: activityId,
        author: "System",
        stage: "Sales Order",
        action: "scheduled follow-up",
        dateLabel,
        timeLabel: "",
        timestampMs: due.getTime(),
        enteredAtMs: Date.now(),
        note: title,
        isFollowUp: true,
      });
      addNotification({
        author: "System",
        title,
        message: `Due ${dateLabel}`,
        stage: "Sales Order",
        recordId: salesOrderId,
        activityId,
        href: `/dashboard/selling/sales-order/${salesOrderId}`,
        time: dateLabel,
      });
    },
    [addActivity, addNotification]
  );

  const createDeliveryChallan = React.useCallback(
    (input: {
      salesOrderId: string;
      partyName: string;
      date: string;
      remarks?: string;
      services?: SlipServiceItem[];
      items: { itemId: string; warehouseQty: number; storeQty: number; rate?: number }[];
    }): { dc: DeliveryChallanRecord | null; error?: string } => {
      if (input.items.length === 0 && !input.services?.length) {
        return { dc: null, error: "Select at least one item to issue." };
      }
      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const ledgerEntries: StockLedgerEntry[] = [];

      const serviceOrder = salesOrdersRef.current.find((order) => order.id === input.salesOrderId);
      const services = input.services ?? [];
      if (services.some((service) =>
        !serviceOrder?.items.some((line) => line.itemId === service.itemId) ||
        items.find((item) => item.id === service.itemId)?.maintainStock !== false
      )) return { dc: null, error: "Select service items from this Sales Order." };
      for (const service of services) {
        const name = items.find((item) => item.id === service.itemId)?.itemName ?? service.itemId;
        const error = getServiceAccessoryError(service, name);
        if (error) return { dc: null, error };
      }
      if (services.some((service) => service.accessories.some((accessory) =>
        !items.some((item) => item.id === accessory.itemId && !isMockItem(item) && item.maintainStock !== false && item.itemGroup === "Accessories")
      ))) return { dc: null, error: "Select stocked accessories." };
      const movements = [
        ...input.items,
        ...services.flatMap((service) => service.accessories),
      ];
      for (const line of movements) {
        if (items.find((item) => item.id === line.itemId)?.maintainStock === false) {
          return { dc: null, error: "Non-stock items cannot be issued or returned." };
        }
        const itemObj = items.find((i) => i.id === line.itemId);
        const total = line.warehouseQty + line.storeQty;
        const uomErr = validateUomQuantity(total, itemObj?.uom ?? "PCS");
        if (uomErr) return { dc: null, error: uomErr };
        const uom = items.find((item) => item.id === line.itemId)?.uom ?? "PCS";
        const quantities = [line.warehouseQty, line.storeQty];
        if (validateUomQuantity(line.warehouseQty + line.storeQty, uom) ||
          quantities.some((qty) => qty !== 0 && validateUomQuantity(qty, uom))) {
          return { dc: null, error: "Enter valid stock quantities." };
        }
        const res = applyLocationStockDeduction(
          nextWh,
          nextSt,
          line.itemId,
          line.warehouseQty,
          line.storeQty
        );
        if (res.error) return { dc: null, error: res.error };
        nextWh = res.warehouseStock;
        nextSt = res.storeStock;
      }

      const dcId = nextDocumentId(
        DOCUMENT_ID_PREFIXES.deliveryChallan,
        deliveryChallansRef.current.map((record) => record.id)
      );

      const dc: DeliveryChallanRecord = {
        id: dcId,
        createdAt: new Date().toISOString(),
        salesOrderId: input.salesOrderId,
        partyName: input.partyName,
        date: input.date,
        status: "Issued",
        remarks: input.remarks,
        ...(services.length ? { services } : {}),
        items: input.items.map((line) => ({
          itemId: line.itemId,
          qty: line.warehouseQty + line.storeQty,
          warehouseQty: line.warehouseQty,
          storeQty: line.storeQty,
          returnedQty: 0,
          billedQty: 0,
          rate: line.rate,
        })),
      };

      const ledgerWh = { ...(proc.warehouseStockByItem ?? {}) };
      const ledgerSt = { ...(proc.storeStockByItem ?? {}) };
      for (const [index, line] of movements.entries()) {
        const itemObj = items.find((i) => i.id === line.itemId);
        if (line.warehouseQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${index}-${line.itemId}-WH`,
            date: input.date,
            itemId: line.itemId,
            itemCode: itemObj?.itemCode ?? line.itemId,
            itemName: itemObj?.itemName ?? line.itemId,
            location: "Warehouse",
            transactionType: "Delivery Challan",
            movementType: "Stock Outward",
            qty: line.warehouseQty,
            previousQty: ledgerWh[line.itemId] ?? 0,
            newQty: (ledgerWh[line.itemId] ?? 0) - line.warehouseQty,
            referenceId: dcId,
            remarks: input.remarks || `DC ${dcId} for ${input.salesOrderId}`,
          });
        }
        if (line.storeQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${index}-${line.itemId}-ST`,
            date: input.date,
            itemId: line.itemId,
            itemCode: itemObj?.itemCode ?? line.itemId,
            itemName: itemObj?.itemName ?? line.itemId,
            location: "Store",
            transactionType: "Delivery Challan",
            movementType: "Stock Outward",
            qty: line.storeQty,
            previousQty: ledgerSt[line.itemId] ?? 0,
            newQty: (ledgerSt[line.itemId] ?? 0) - line.storeQty,
            referenceId: dcId,
            remarks: input.remarks || `DC ${dcId} for ${input.salesOrderId}`,
          });
        }
        ledgerWh[line.itemId] = (ledgerWh[line.itemId] ?? 0) - line.warehouseQty;
        ledgerSt[line.itemId] = (ledgerSt[line.itemId] ?? 0) - line.storeQty;
      }

      setDeliveryChallans((prev) => [dc, ...prev]);
      setProcurementState((prev) => {
        let next: ProcurementState = {
          ...prev,
          warehouseStockByItem: nextWh,
          storeStockByItem: nextSt,
          stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
            (acc, k) => {
              acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
              return acc;
            },
            {}
          ),
          stockLedger: [...ledgerEntries, ...(prev.stockLedger ?? [])],
        };
        for (const line of dc.items) {
          next = applyDcIssuance(
            next,
            input.salesOrderId,
            line.itemId,
            line.qty,
            undefined,
            true
          );
        }
        return services.some((service) => service.accessories.length)
          ? reconcileStockDemand(next, itemsRef.current, salesOrdersRef.current, quotationsRef.current, finalOrdersRef.current)
          : next;
      });

      recordLifecycleActivity(
        input.salesOrderId,
        "Sales Order",
        `issued ${dc.id}`,
        movements.length ? `${dc.id} issued; stock moved out of inventory.` : `${dc.id} issued with no stock movement.`
      );

      return { dc };
    },
    [
      deliveryChallans,
      items,
      procurementState.storeStockByItem,
      procurementState.warehouseStockByItem,
      recordLifecycleActivity,
    ]
  );

  const updateSlipPaymentStatus = React.useCallback(
    (
      type: "DC Slip" | "Sample Slip",
      id: string,
      paymentStatus: "Paid" | "Partial" | "Unpaid"
    ) => {
      if (type !== "Sample Slip") return;
      setSamples((prev) =>
        prev.map((sample) =>
          sample.id === id ? { ...sample, paymentStatus } : sample
        )
      );
    },
    []
  );

  const returnDeliveryChallanItems = React.useCallback(
    (input: {
      dcId: string;
      date: string;
      remarks?: string;
      salesReturn?: boolean;
      items: { itemId: string; warehouseQty: number; storeQty: number }[];
    }): { error?: string } => {
      const dc = deliveryChallansRef.current.find((d) => d.id === input.dcId);
      if (!dc) return { error: `Delivery Challan ${input.dcId} not found.` };
      if (dc.status === "Cancelled") {
        return { error: `Cannot return items against cancelled Delivery Challan ${dc.id}.` };
      }
      if (input.items.length === 0) {
        return { error: "Enter at least one item quantity to return." };
      }
      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const ledgerEntries: StockLedgerEntry[] = [];
      const requestedItems = Array.from(
        input.items.reduce((byItem, ret) => {
          const previous = byItem.get(ret.itemId) ?? { itemId: ret.itemId, warehouseQty: 0, storeQty: 0 };
          byItem.set(ret.itemId, {
            itemId: ret.itemId,
            warehouseQty: previous.warehouseQty + ret.warehouseQty,
            storeQty: previous.storeQty + ret.storeQty,
          });
          return byItem;
        }, new Map<string, { itemId: string; warehouseQty: number; storeQty: number }>())
      ).map(([, ret]) => ret);

      for (const ret of requestedItems) {
        if (items.find((item) => item.id === ret.itemId)?.maintainStock === false) {
          return { error: "Non-stock items cannot be issued or returned." };
        }
        const dcLine = dc.items.find((l) => l.itemId === ret.itemId);
        if (!dcLine) return { error: `Item ${ret.itemId} not found on ${input.dcId}.` };
        if (
          !Number.isFinite(ret.warehouseQty) ||
          !Number.isFinite(ret.storeQty) ||
          ret.warehouseQty < 0 ||
          ret.storeQty < 0 ||
          ret.warehouseQty + ret.storeQty <= 0
        ) {
          return { error: `Enter a valid return quantity for ${ret.itemId}.` };
        }
        const retTotal = ret.warehouseQty + ret.storeQty;
        const eligible = input.salesReturn
          ? dcLine.billedQty - (dcLine.salesReturnedQty ?? 0)
          : dcLine.qty - dcLine.returnedQty - dcLine.billedQty;
        if (retTotal > eligible) {
          return {
            error: input.salesReturn
              ? `Cannot return ${retTotal} for ${ret.itemId}; only ${eligible} units from a Final Order on ${dc.id} remain returnable.`
              : `Cannot return ${retTotal} for ${ret.itemId}; only ${eligible} unbilled units are eligible.`,
          };
        }
        const res = applyLocationStockAddition(
          nextWh,
          nextSt,
          ret.itemId,
          ret.warehouseQty,
          ret.storeQty
        );
        if (res.error) return { error: res.error };
        nextWh = res.warehouseStock;
        nextSt = res.storeStock;
      }

      const updatedItems = dc.items.map((line) => {
        const ret = requestedItems.find((r) => r.itemId === line.itemId);
        if (!ret) return line;
        const retTotal = ret.warehouseQty + ret.storeQty;
        return {
          ...line,
          returnedQty: line.returnedQty + retTotal,
          ...(input.salesReturn
            ? { salesReturnedQty: (line.salesReturnedQty ?? 0) + retTotal }
            : {}),
        };
      });
      const allReturned = updatedItems.every((l) => l.returnedQty >= l.qty);
      const anyReturned = updatedItems.some((l) => l.returnedQty > 0);
      const returnId = nextDocumentId(
        input.salesReturn
          ? DOCUMENT_ID_PREFIXES.salesReturn
          : DOCUMENT_ID_PREFIXES.materialReturn,
        [
          ...deliveryChallansRef.current.flatMap((record) =>
            (record.returns ?? []).map((returnRecord) => returnRecord.id)
          ),
          ...samplesRef.current.flatMap((record) =>
            (record.returns ?? []).map((returnRecord) => returnRecord.id)
          ),
        ]
      );
      const returnRecord: MaterialMovementReturnRecord = {
        id: returnId,
        createdAt: new Date().toISOString(),
        type: input.salesReturn ? "SR" : "MR",
        sourceType: "DC",
        sourceId: dc.id,
        salesOrderId: dc.salesOrderId,
        partyName: dc.partyName,
        date: input.date,
        items: requestedItems,
        remarks: input.remarks,
      };

      for (const ret of requestedItems) {
        const itemObj = items.find((i) => i.id === ret.itemId);
        const afterTotal = (nextWh[ret.itemId] ?? 0) + (nextSt[ret.itemId] ?? 0);
        if (ret.warehouseQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${ret.itemId}-WH-RET`,
            date: input.date,
            itemId: ret.itemId,
            itemCode: itemObj?.itemCode ?? ret.itemId,
            itemName: itemObj?.itemName ?? ret.itemId,
            location: "Warehouse",
            transactionType: input.salesReturn ? "Sales Return" : "Material Return",
            movementType: "Stock Inward",
            qty: ret.warehouseQty,
            previousQty: (nextWh[ret.itemId] ?? 0) - ret.warehouseQty,
            newQty: nextWh[ret.itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against ${dc.id}`,
          });
        }
        if (ret.storeQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${ret.itemId}-ST-RET`,
            date: input.date,
            itemId: ret.itemId,
            itemCode: itemObj?.itemCode ?? ret.itemId,
            itemName: itemObj?.itemName ?? ret.itemId,
            location: "Store",
            transactionType: input.salesReturn ? "Sales Return" : "Material Return",
            movementType: "Stock Inward",
            qty: ret.storeQty,
            previousQty: (nextSt[ret.itemId] ?? 0) - ret.storeQty,
            newQty: nextSt[ret.itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against ${dc.id}`,
          });
        }
      }

      setDeliveryChallans((prev) =>
        prev.map((d) =>
          d.id === dc.id
            ? {
                ...d,
                status: allReturned
                  ? "Returned"
                  : anyReturned
                  ? "Partially Returned"
                  : d.status,
                items: updatedItems,
                returns: [...(d.returns ?? []), returnRecord],
              }
            : d
        )
      );
      setProcurementState((prev) => {
        let next: ProcurementState = {
          ...prev,
          warehouseStockByItem: nextWh,
          storeStockByItem: nextSt,
          stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
            (acc, k) => {
              acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
              return acc;
            },
            {}
          ),
          stockLedger: [...ledgerEntries, ...(prev.stockLedger ?? [])],
        };
        if (input.salesReturn) return next;
        for (const ret of requestedItems) {
          next = applyDcReturn(
            next,
            dc.salesOrderId,
            ret.itemId,
            ret.warehouseQty + ret.storeQty,
            undefined,
            true
          );
        }
        return next;
      });
      if (input.salesReturn) {
        const creditNoteId = nextDocumentId(
          DOCUMENT_ID_PREFIXES.creditNote,
          financialTransactionsRef.current
            .filter((transaction) => transaction.type === "Credit Note")
            .map((transaction) => transaction.id)
        );
        const salesOrder = salesOrdersRef.current.find((order) => order.id === dc.salesOrderId);
        setFinancialTransactions((prev) => [
          {
            id: creditNoteId,
            createdAt: new Date().toISOString(),
            salesOrderId: dc.salesOrderId,
            quotationId: salesOrder?.quotationId,
            enquiryId: salesOrder?.enquiryId,
            partyName: dc.partyName,
            date: input.date,
            type: "Credit Note",
            amount: 0,
            reference: returnId,
            remarks: `Pending Credit Note for ${returnId}`,
            status: "Pending",
          },
          ...prev,
        ]);
      }
      return {};
    },
    [
      deliveryChallans,
      items,
      procurementState.storeStockByItem,
      procurementState.warehouseStockByItem,
      setFinancialTransactions,
      financialTransactionsRef,
      salesOrdersRef,
      samplesRef,
    ]
  );

  const returnItemsAcrossSources = React.useCallback(
    (input: {
      type: "Sales Return" | "Material Return";
      date: string;
      remarks?: string;
      allocations: {
        sourceType: "DC" | "Sample" | "Final Order";
        sourceId: string;
        itemId: string;
        warehouseQty: number;
        storeQty: number;
      }[];
    }): { error?: string } => {
      if (input.allocations.length === 0) {
        return { error: "No eligible quantity was found for this return." };
      }

      const nextDcs = [...deliveryChallansRef.current];
      const nextSamples = [...samplesRef.current];
      const nextFinalOrders = [...finalOrdersRef.current];
      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const stockEntries: StockLedgerEntry[] = [];
      const creditNotes: FinancialTransactionRecord[] = [];
      const directDcReturns: { salesOrderId: string; itemId: string; qty: number }[] = [];
      const existingReturnIds = [
        ...nextDcs.flatMap((record) => (record.returns ?? []).map((ret) => ret.id)),
        ...nextSamples.flatMap((record) => (record.returns ?? []).map((ret) => ret.id)),
        ...nextFinalOrders.flatMap((record) => (record.returns ?? []).map((ret) => ret.id)),
      ];
      const existingCreditNoteIds = financialTransactionsRef.current
        .filter((transaction) => transaction.type === "Credit Note")
        .map((transaction) => transaction.id);
      const now = Date.now();
      const materialReturnId = input.type === "Material Return"
        ? nextDocumentId(DOCUMENT_ID_PREFIXES.materialReturn, existingReturnIds)
        : undefined;

      for (const [index, allocation] of input.allocations.entries()) {
        const { sourceType, sourceId, itemId, warehouseQty, storeQty } = allocation;
        if (
          !Number.isFinite(warehouseQty) ||
          !Number.isFinite(storeQty) ||
          warehouseQty < 0 ||
          storeQty < 0 ||
          warehouseQty + storeQty <= 0
        ) {
          return { error: `Enter a valid return quantity for ${itemId}.` };
        }
        const quantity = warehouseQty + storeQty;
        const item = items.find((candidate) => candidate.id === itemId);
        if (item?.maintainStock === false) {
          return { error: "Non-stock items cannot be issued or returned." };
        }
        const uomError = validateUomQuantity(quantity, item?.uom ?? "PCS");
        if (uomError) return { error: uomError };

        if (
          (input.type === "Sales Return" && sourceType !== "Final Order") ||
          (input.type === "Material Return" && sourceType === "Final Order")
        ) {
          return { error: `Invalid ${input.type.toLowerCase()} source ${sourceId}.` };
        }

        let sourceSalesOrderId = "";
        let sourcePartyName = "";
        let sourceLines: { qty: number; eligible: number }[] = [];
        if (sourceType === "DC") {
          const dc = nextDcs.find((record) => record.id === sourceId);
          if (!dc || dc.status === "Cancelled") {
            return { error: `Delivery Challan ${sourceId} is not available for return.` };
          }
          sourceSalesOrderId = dc.salesOrderId;
          sourcePartyName = dc.partyName;
          sourceLines = dc.items
            .filter((line) => line.itemId === itemId)
            .map((line) => ({
              qty: line.qty,
              eligible: Math.max(0, line.qty - line.returnedQty - line.billedQty),
            }));
          const accessoryQty = returnableServiceAccessoryQty(dc, itemId);
          if (accessoryQty > 0) sourceLines.push({ qty: accessoryQty, eligible: accessoryQty });
        } else if (sourceType === "Sample") {
          const sample = nextSamples.find((record) => record.id === sourceId);
          if (!sample) return { error: `Sample ${sourceId} was not found.` };
          sourceSalesOrderId = sample.salesOrderId ?? "";
          sourcePartyName = sample.partyName;
          sourceLines = sample.items
            .filter((line) => line.itemId === itemId)
            .map((line) => ({
              qty: line.qty,
              eligible: Math.max(0, line.qty - line.returnedQty - line.convertedQty - (line.finalOrderQty ?? 0)),
            }));
          const accessoryQty = returnableServiceAccessoryQty(sample, itemId);
          if (accessoryQty > 0) sourceLines.push({ qty: accessoryQty, eligible: accessoryQty });
        } else {
          const finalOrder = nextFinalOrders.find((record) => record.id === sourceId);
          if (!finalOrder) {
            return { error: `Final Order ${sourceId} was not found.` };
          }
          if (input.type === "Sales Return" && !canSalesReturnFinalOrder(finalOrder)) {
            return { error: `Submit Final Order ${sourceId} before recording a sales return.` };
          }
          sourceSalesOrderId = finalOrder.salesOrderId;
          sourcePartyName = finalOrder.partyName;
          sourceLines = (finalOrder.items ?? [])
            .filter((line) => line.itemId === itemId)
            .map((line) => ({
              qty: line.qty,
              eligible: returnableFinalOrderQty(line, nextDcs),
            }));
        }

        const eligibleQty = sourceLines.reduce((sum, line) => sum + line.eligible, 0);
        if (sourceLines.length === 0) {
          return { error: `Item ${itemId} is not on ${sourceId}.` };
        }
        if (quantity > eligibleQty) {
          return {
            error:
              input.type === "Sales Return"
                ? `Only ${eligibleQty} units of ${itemId} remain returnable on ${sourceId}.`
                : `Only ${eligibleQty} unbilled units of ${itemId} remain on ${sourceId}.`,
          };
        }

        const stockResult = applyLocationStockAddition(
          nextWh,
          nextSt,
          itemId,
          warehouseQty,
          storeQty
        );
        if (stockResult.error) return { error: stockResult.error };
        const previousWh = nextWh[itemId] ?? 0;
        const previousSt = nextSt[itemId] ?? 0;
        nextWh = stockResult.warehouseStock;
        nextSt = stockResult.storeStock;

        const returnId = materialReturnId ??
          nextDocumentId(DOCUMENT_ID_PREFIXES.salesReturn, existingReturnIds);
        existingReturnIds.push(returnId);
        const createdAt = new Date(materialReturnId ? now : now + index).toISOString();
        const returnRecord: MaterialMovementReturnRecord = {
          id: returnId,
          createdAt,
          type: input.type === "Sales Return" ? "SR" : "MR",
          sourceType,
          sourceId,
          salesOrderId: sourceSalesOrderId || undefined,
          partyName: sourcePartyName,
          date: input.date,
          items: [{ itemId, warehouseQty, storeQty }],
          remarks: input.remarks || `${returnId} against ${sourceId}`,
        };

        if (sourceType === "DC") {
          const dcIndex = nextDcs.findIndex((record) => record.id === sourceId);
          const dc = nextDcs[dcIndex];
          let remaining = quantity;
          const updatedItems = dc.items.map((line) => {
            if (line.itemId !== itemId || remaining <= 0) return line;
            const add = Math.min(
              remaining,
              Math.max(0, line.qty - line.returnedQty - line.billedQty)
            );
            remaining -= add;
            return { ...line, returnedQty: line.returnedQty + add };
          });
          if (quantity > remaining) directDcReturns.push({ salesOrderId: dc.salesOrderId, itemId, qty: quantity - remaining });
          const services = returnServiceAccessories(dc, itemId, remaining);
          const allReturned = !dc.services?.length && updatedItems.every((line) => line.returnedQty >= line.qty);
          const anyReturned = remaining > 0 || updatedItems.some((line) => line.returnedQty > 0);
          nextDcs[dcIndex] = {
            ...dc,
            services,
            status: allReturned ? "Returned" : anyReturned ? "Partially Returned" : dc.status,
            items: updatedItems,
            returns: [...(dc.returns ?? []), returnRecord],
          };
        } else if (sourceType === "Sample") {
          const sampleIndex = nextSamples.findIndex((record) => record.id === sourceId);
          const sample = nextSamples[sampleIndex];
          let remaining = quantity;
          const updatedItems = sample.items.map((line) => {
            if (line.itemId !== itemId || remaining <= 0) return line;
            const add = Math.min(
              remaining,
              Math.max(0, line.qty - line.returnedQty - line.convertedQty - (line.finalOrderQty ?? 0))
            );
            remaining -= add;
            return { ...line, returnedQty: line.returnedQty + add };
          });
          const services = returnServiceAccessories(sample, itemId, remaining);
          const allReturned = !sample.services?.length && updatedItems.every(
            (line) => line.returnedQty + line.convertedQty >= line.qty
          );
          nextSamples[sampleIndex] = {
            ...sample,
            services,
            status: allReturned ? "Returned" : "Partially Returned",
            items: updatedItems,
            returns: [...(sample.returns ?? []), returnRecord],
          };
        } else {
          const finalOrderIndex = nextFinalOrders.findIndex(
            (record) => record.id === sourceId
          );
          const finalOrder = nextFinalOrders[finalOrderIndex];
          let remaining = quantity;
          const updatedItems = (finalOrder.items ?? []).map((line) => {
            if (line.itemId !== itemId || remaining <= 0) return line;
            const add = Math.min(
              remaining,
              returnableFinalOrderQty(line, nextDcs)
            );
            remaining -= add;
            return { ...line, salesReturnedQty: (line.salesReturnedQty ?? 0) + add };
          });
          nextFinalOrders[finalOrderIndex] = {
            ...finalOrder,
            items: updatedItems,
            returns: [...(finalOrder.returns ?? []), returnRecord],
          };
        }

        if (warehouseQty > 0) {
          stockEntries.push({
            id: `SL-${now + index}-${itemId}-WH-RET`,
            date: input.date,
            itemId,
            itemCode: item?.itemCode ?? itemId,
            itemName: item?.itemName ?? itemId,
            location: "Warehouse",
            transactionType: input.type,
            movementType: "Stock Inward",
            qty: warehouseQty,
            previousQty: previousWh,
            newQty: nextWh[itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against ${sourceId}`,
          });
        }
        if (storeQty > 0) {
          stockEntries.push({
            id: `SL-${now + index}-${itemId}-ST-RET`,
            date: input.date,
            itemId,
            itemCode: item?.itemCode ?? itemId,
            itemName: item?.itemName ?? itemId,
            location: "Store",
            transactionType: input.type,
            movementType: "Stock Inward",
            qty: storeQty,
            previousQty: previousSt,
            newQty: nextSt[itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against ${sourceId}`,
          });
        }

        if (input.type === "Sales Return") {
          const creditNoteId = nextDocumentId(
            DOCUMENT_ID_PREFIXES.creditNote,
            [...existingCreditNoteIds, ...creditNotes.map((note) => note.id)]
          );
          const salesOrder = salesOrdersRef.current.find(
            (order) => order.id === sourceSalesOrderId
          );
          creditNotes.push({
            id: creditNoteId,
            createdAt,
            salesOrderId: sourceSalesOrderId,
            quotationId: salesOrder?.quotationId,
            enquiryId: salesOrder?.enquiryId,
            partyName: sourcePartyName,
            date: input.date,
            type: "Credit Note",
            amount: 0,
            reference: returnId,
            remarks: `Pending Credit Note for ${returnId}`,
            status: "Pending",
          });
        }
      }

      setDeliveryChallans(nextDcs);
      setSamples(nextSamples);
      if (input.type === "Sales Return") setFinalOrders(nextFinalOrders);
      setProcurementState((prev) => {
        let next: ProcurementState = {
          ...prev,
          warehouseStockByItem: nextWh,
          storeStockByItem: nextSt,
          stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
            (acc, itemId) => {
              acc[itemId] = (nextWh[itemId] ?? 0) + (nextSt[itemId] ?? 0);
              return acc;
            },
            {}
          ),
          stockLedger: [...stockEntries, ...(prev.stockLedger ?? [])],
        };
        for (const allocation of directDcReturns) {
          next = applyDcReturn(next, allocation.salesOrderId, allocation.itemId, allocation.qty, undefined, true);
        }
        return next;
      });
      if (creditNotes.length > 0) {
        setFinancialTransactions((prev) => [...creditNotes, ...prev]);
      }
      return {};
    },
    [
      items,
      setDeliveryChallans,
      setSamples,
      setFinalOrders,
      setProcurementState,
      setFinancialTransactions,
      financialTransactionsRef,
      salesOrdersRef,
    ]
  );

  const reviseDeliveryChallan = React.useCallback(
    (input: {
      dcId: string;
      date?: string;
      remarks?: string;
      items: { itemId: string; warehouseQty: number; storeQty: number }[];
    }): { error?: string } => {
      const dc = deliveryChallansRef.current.find((d) => d.id === input.dcId);
      if (!dc) return { error: `Delivery Challan ${input.dcId} not found.` };

      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const ledgerEntries: StockLedgerEntry[] = [];
      const revDate = input.date || dc.date;

      const updatedLines = dc.items.map((oldLine) => {
        const nextInput = input.items.find((i) => i.itemId === oldLine.itemId);
        if (!nextInput) return oldLine;
        const newTotal = nextInput.warehouseQty + nextInput.storeQty;
        const minAllowed = oldLine.returnedQty + oldLine.billedQty;
        if (newTotal < minAllowed) {
          throw new Error(
            `Cannot reduce ${oldLine.itemId} below returned + billed qty (${minAllowed}).`
          );
        }
        return {
          ...oldLine,
          qty: newTotal,
          warehouseQty: nextInput.warehouseQty,
          storeQty: nextInput.storeQty,
        };
      });

      try {
        for (const oldLine of dc.items) {
          const nextInput = input.items.find((i) => i.itemId === oldLine.itemId);
          if (!nextInput) continue;
          const itemObj = items.find((i) => i.id === oldLine.itemId);
          const uomErr = validateUomQuantity(
            Math.max(1, nextInput.warehouseQty + nextInput.storeQty),
            itemObj?.uom ?? "PCS"
          );
          if (uomErr && nextInput.warehouseQty + nextInput.storeQty > 0) {
            return { error: uomErr };
          }
          const deltaWh = nextInput.warehouseQty - oldLine.warehouseQty;
          const deltaSt = nextInput.storeQty - oldLine.storeQty;
          if (deltaWh > 0 || deltaSt > 0) {
            const res = applyLocationStockDeduction(
              nextWh,
              nextSt,
              oldLine.itemId,
              Math.max(0, deltaWh),
              Math.max(0, deltaSt)
            );
            if (res.error) return { error: res.error };
            nextWh = res.warehouseStock;
            nextSt = res.storeStock;
          }
          if (deltaWh < 0 || deltaSt < 0) {
            const res = applyLocationStockAddition(
              nextWh,
              nextSt,
              oldLine.itemId,
              Math.max(0, -deltaWh),
              Math.max(0, -deltaSt)
            );
            if (res.error) return { error: res.error };
            nextWh = res.warehouseStock;
            nextSt = res.storeStock;
          }
          if (deltaWh !== 0) {
            ledgerEntries.push({
              id: `SL-${Date.now()}-${oldLine.itemId}-WH-REV`,
              date: revDate,
              itemId: oldLine.itemId,
              itemCode: itemObj?.itemCode ?? oldLine.itemId,
              itemName: itemObj?.itemName ?? oldLine.itemId,
              location: "Warehouse",
              transactionType: "Delivery Challan",
              movementType: deltaWh > 0 ? "Stock Outward" : "Stock Inward",
              qty: Math.abs(deltaWh),
              previousQty: (nextWh[oldLine.itemId] ?? 0) + deltaWh,
              newQty: nextWh[oldLine.itemId] ?? 0,
              referenceId: dc.id,
              remarks: input.remarks || `Revision of ${dc.id}`,
            });
          }
          if (deltaSt !== 0) {
            ledgerEntries.push({
              id: `SL-${Date.now()}-${oldLine.itemId}-ST-REV`,
              date: revDate,
              itemId: oldLine.itemId,
              itemCode: itemObj?.itemCode ?? oldLine.itemId,
              itemName: itemObj?.itemName ?? oldLine.itemId,
              location: "Store",
              transactionType: "Delivery Challan",
              movementType: deltaSt > 0 ? "Stock Outward" : "Stock Inward",
              qty: Math.abs(deltaSt),
              previousQty: (nextSt[oldLine.itemId] ?? 0) + deltaSt,
              newQty: nextSt[oldLine.itemId] ?? 0,
              referenceId: dc.id,
              remarks: input.remarks || `Revision of ${dc.id}`,
            });
          }
        }
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Revision failed." };
      }

      setDeliveryChallans((prev) =>
        prev.map((d) =>
          d.id === dc.id
            ? { ...d, items: updatedLines, remarks: input.remarks ?? d.remarks }
            : d
        )
      );
      setProcurementState((prev) => {
        let next: ProcurementState = {
          ...prev,
          warehouseStockByItem: nextWh,
          storeStockByItem: nextSt,
          stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
            (acc, k) => {
              acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
              return acc;
            },
            {}
          ),
          stockLedger: [...ledgerEntries, ...(prev.stockLedger ?? [])],
        };
        for (const oldLine of dc.items) {
          const nextInput = input.items.find((i) => i.itemId === oldLine.itemId);
          if (!nextInput) continue;
          const deltaTotal = nextInput.warehouseQty + nextInput.storeQty - oldLine.qty;
          if (deltaTotal > 0) {
            next = applyDcIssuance(
              next,
              dc.salesOrderId,
              oldLine.itemId,
              deltaTotal,
              undefined,
              true
            );
          } else if (deltaTotal < 0) {
            next = applyDcReturn(
              next,
              dc.salesOrderId,
              oldLine.itemId,
              -deltaTotal,
              undefined,
              true
            );
          }
        }
        return next;
      });
      return {};
    },
    [items]
  );

  const prepareFinalOrder = React.useCallback(
    (input: FinalOrderInput, preview = false) => {
      const proc = procurementStateRef.current;
      const finalOrderId = nextFinalOrderId(finalOrdersRef.current);
      const itemUoms = Object.fromEntries(items.map((i) => [i.id, i.uom]));
      const itemMeta = Object.fromEntries(
        items.map((i) => [i.id, { itemCode: i.itemCode, itemName: i.itemName, maintainStock: i.maintainStock }])
      );
      return validateAndPrepareFinalOrder({
        preview,
        salesOrders: salesOrdersRef.current.map((order) => {
          if (order.id !== input.salesOrderId) return order;
          const quote = quotationsRef.current.find((record) => record.id === order.quotationId);
          const quoteLines = quote ? getQuotationSalesOrderItems(quote) : [];
          return {
            ...order,
            items: order.items.map((line) => ({
              ...line,
              accessoryQuantities: line.accessoryQuantities ?? quotationAccessoryQuantities(
                quoteLines.find((quoted) => quoted.id === line.id && quoted.itemId === line.itemId) ??
                quoteLines.find((quoted) => quoted.itemId === line.itemId)
              ),
            })),
          };
        }),
        deliveryChallans: deliveryChallansRef.current,
        samples: samplesRef.current,
        finalOrders: finalOrdersRef.current,
        warehouseStock: proc.warehouseStockByItem ?? {},
        storeStock: proc.storeStockByItem ?? {},
        fulfilledBySoItem: getFulfilledQtyByItem(proc, input.salesOrderId),
        itemUoms,
        itemMeta,
        input: { ...input, id: finalOrderId },
      });
    },
    [items, finalOrdersRef]
  );

  const previewFinalOrder = React.useCallback((input: FinalOrderInput) => {
    const result = prepareFinalOrder(input, true);
    return {
      lines: result.allocationLines,
      billedItems: result.billedItems,
      directServiceIds: result.directServiceIds,
      lockServiceAmounts: result.lockServiceAmounts,
      error: result.error,
    };
  }, [prepareFinalOrder]);

  const createFinalOrderFromDcs = React.useCallback(
    (input: FinalOrderInput) => {
      const proc = procurementStateRef.current;
      const result = prepareFinalOrder(input);
      if (result.error || !result.finalOrder) {
        return { finalOrder: null, salesOrderSubmitted: false, error: result.error };
      }

      const fo: FinalOrderRecord = {
        ...result.finalOrder,
        regularSlip: result.finalOrder.regularSlip
          ? {
              ...result.finalOrder.regularSlip,
              id: result.finalOrder.regularSlip.id || nextDocumentId(
                DOCUMENT_ID_PREFIXES.regularSlip,
                finalOrdersRef.current.flatMap((order) => order.regularSlip ? [order.regularSlip.id] : [])
              ),
            }
          : undefined,
        createdAt: new Date().toISOString(),
      };
      const directItems = result.billedItems.filter((line) => line.warehouseQty !== undefined);

      if (!result.isDirect) {
        setDeliveryChallans(result.deliveryChallans);
        setSamples(result.samples);
      }
      if (directItems.length > 0 || result.accessoryDeductions.length > 0) {
        const prevWh = { ...proc.warehouseStockByItem };
        const prevSt = { ...proc.storeStockByItem };
        const nextWh = result.warehouseStock;
        const nextSt = result.storeStock;
        const directLedger: StockLedgerEntry[] = [];

        for (const [index, req] of [...directItems, ...result.accessoryDeductions].entries()) {
          const accessory = index >= directItems.length;
          const remarks = accessory
            ? `Accessory usage for ${input.salesOrderId} via ${fo.id}`
            : `Direct Final Order ${fo.id} for ${input.salesOrderId}`;
          const itemObj = items.find((i) => i.id === req.itemId);
          const whQty = req.warehouseQty ?? 0;
          const stQty = req.storeQty ?? 0;
          if (whQty > 0) {
            directLedger.push({
              id: `SL-${fo.id}-${index}-${req.itemId}-FO-WH`,
              date: fo.date,
              itemId: req.itemId,
              itemCode: itemObj?.itemCode ?? req.itemId,
              itemName: itemObj?.itemName ?? req.itemId,
              location: "Warehouse",
              transactionType: "Direct Final Order",
              movementType: "Stock Outward",
              qty: whQty,
              previousQty: prevWh[req.itemId] ?? 0,
              newQty: (prevWh[req.itemId] ?? 0) - whQty,
              referenceId: fo.id,
              remarks,
            });
          }
          if (whQty > 0) prevWh[req.itemId] = (prevWh[req.itemId] ?? 0) - whQty;
          if (stQty > 0) {
            directLedger.push({
              id: `SL-${fo.id}-${index}-${req.itemId}-FO-ST`,
              date: fo.date,
              itemId: req.itemId,
              itemCode: itemObj?.itemCode ?? req.itemId,
              itemName: itemObj?.itemName ?? req.itemId,
              location: "Store",
              transactionType: "Direct Final Order",
              movementType: "Stock Outward",
              qty: stQty,
              previousQty: prevSt[req.itemId] ?? 0,
              newQty: (prevSt[req.itemId] ?? 0) - stQty,
              referenceId: fo.id,
              remarks,
            });
          }
          if (stQty > 0) prevSt[req.itemId] = (prevSt[req.itemId] ?? 0) - stQty;
        }

        setProcurementState((prev) => {
          let next: ProcurementState = {
            ...prev,
            warehouseStockByItem: nextWh,
            storeStockByItem: nextSt,
            stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<
              Record<string, number>
            >((acc, k) => {
              acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
              return acc;
            }, {}),
            stockLedger: [...directLedger, ...(prev.stockLedger ?? [])],
          };
          for (const req of directItems) {
            next = applyDcIssuance(
              next,
              input.salesOrderId,
              req.itemId,
              req.qty,
              undefined,
              true
            );
          }
          return reconcileStockDemand(
            next, itemsRef.current, salesOrdersRef.current, quotationsRef.current,
            [fo, ...finalOrdersRef.current]
          );
        });
      }

      setFinalOrders((prev) => [fo, ...prev]);
      recordLifecycleActivity(
        fo.id,
        "Final Order",
        fo.status === "Draft" ? "drafted" : "submitted"
      );
      const salesOrder = salesOrdersRef.current.find((order) => order.id === fo.salesOrderId);
      let salesOrderSubmitted = false;
      if (result.completesSalesOrder && salesOrder?.status === "Confirmed") {
        saveSalesOrder({ ...salesOrder, status: "Submitted" }, salesOrder.id);
        recordLifecycleActivity(salesOrder.id, "Sales Order");
        salesOrderSubmitted = true;
      }
      return { finalOrder: fo, salesOrderSubmitted };
    },
    [items, finalOrdersRef, setSamples, recordLifecycleActivity, prepareFinalOrder, saveSalesOrder, salesOrdersRef]
  );

  const createSample = React.useCallback(
    (input: {
      salesOrderId?: string;
      partyName: string;
      salesExecutive?: string;
      issueDate: string;
      expectedReturnDate: string;
      paymentStatus?: "Paid" | "Partial" | "Unpaid";
      remarks?: string;
      services?: SlipServiceItem[];
      items: { itemId: string; warehouseQty: number; storeQty: number; rate?: number }[];
    }): { sample: SampleRecord | null; error?: string } => {
      if (!input.expectedReturnDate.trim()) {
        return { sample: null, error: "Select a sample follow-up date." };
      }
      if (input.services?.length) {
        return { sample: null, error: "Service items cannot be added to a Sample Slip." };
      }
      if (input.items.length === 0) {
        return { sample: null, error: "Select at least one item for sampling." };
      }
      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const ledgerEntries: StockLedgerEntry[] = [];

      const movements = input.items;
      for (const line of movements) {
        if (items.find((item) => item.id === line.itemId)?.maintainStock === false) {
          return { sample: null, error: "Non-stock items cannot be issued or returned." };
        }
        const uom = items.find((item) => item.id === line.itemId)?.uom ?? "PCS";
        const quantities = [line.warehouseQty, line.storeQty];
        if (validateUomQuantity(line.warehouseQty + line.storeQty, uom) ||
          quantities.some((qty) => qty !== 0 && validateUomQuantity(qty, uom))) {
          return { sample: null, error: "Enter valid stock quantities." };
        }
        const res = applyLocationStockDeduction(
          nextWh,
          nextSt,
          line.itemId,
          line.warehouseQty,
          line.storeQty
        );
        if (res.error) return { sample: null, error: res.error };
        nextWh = res.warehouseStock;
        nextSt = res.storeStock;
      }

      const sampleId = nextDocumentId(
        DOCUMENT_ID_PREFIXES.sample,
        samplesRef.current.map((record) => record.id)
      );

      const sample: SampleRecord = {
        id: sampleId,
        createdAt: new Date().toISOString(),
        salesOrderId: input.salesOrderId,
        partyName: input.partyName,
        salesExecutive: input.salesExecutive,
        issueDate: input.issueDate,
        expectedReturnDate: input.expectedReturnDate,
        remarks: input.remarks,
        status: "Issued",
        paymentStatus: input.paymentStatus,
        items: input.items.map((line) => ({
          itemId: line.itemId,
          qty: line.warehouseQty + line.storeQty,
          warehouseQty: line.warehouseQty,
          storeQty: line.storeQty,
          returnedQty: 0,
          convertedQty: 0,
          rate: line.rate,
        })),
      };

      const ledgerWh = { ...(proc.warehouseStockByItem ?? {}) };
      const ledgerSt = { ...(proc.storeStockByItem ?? {}) };
      for (const [index, line] of movements.entries()) {
        const itemObj = items.find((i) => i.id === line.itemId);
        if (line.warehouseQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${index}-${line.itemId}-SMP-WH`,
            date: input.issueDate,
            itemId: line.itemId,
            itemCode: itemObj?.itemCode ?? line.itemId,
            itemName: itemObj?.itemName ?? line.itemId,
            location: "Warehouse",
            transactionType: "Sample Issuance",
            movementType: "Stock Outward",
            qty: line.warehouseQty,
            previousQty: ledgerWh[line.itemId] ?? 0,
            newQty: (ledgerWh[line.itemId] ?? 0) - line.warehouseQty,
            referenceId: sampleId,
            remarks: input.remarks || `Sample ${sampleId}`,
          });
        }
        if (line.storeQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${index}-${line.itemId}-SMP-ST`,
            date: input.issueDate,
            itemId: line.itemId,
            itemCode: itemObj?.itemCode ?? line.itemId,
            itemName: itemObj?.itemName ?? line.itemId,
            location: "Store",
            transactionType: "Sample Issuance",
            movementType: "Stock Outward",
            qty: line.storeQty,
            previousQty: ledgerSt[line.itemId] ?? 0,
            newQty: (ledgerSt[line.itemId] ?? 0) - line.storeQty,
            referenceId: sampleId,
            remarks: input.remarks || `Sample ${sampleId}`,
          });
        }
        ledgerWh[line.itemId] = (ledgerWh[line.itemId] ?? 0) - line.warehouseQty;
        ledgerSt[line.itemId] = (ledgerSt[line.itemId] ?? 0) - line.storeQty;
      }

      setSamples((prev) => [sample, ...prev]);
      setProcurementState((prev) => {
        const next = {
          ...prev,
          warehouseStockByItem: nextWh,
          storeStockByItem: nextSt,
          stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
            (acc, k) => {
              acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
              return acc;
            },
            {}
          ),
          stockLedger: [...ledgerEntries, ...(prev.stockLedger ?? [])],
        };
        return next;
      });
      if (input.expectedReturnDate) {
        setFollowUps((prev) => [
          {
            id: `FU-${crypto.randomUUID()}`,
            salesOrderId: input.salesOrderId,
            sampleId,
            partyName: input.partyName,
            dueDate: input.expectedReturnDate,
            title: `Sample Return Follow-up (${sampleId})`,
            remarks: input.remarks,
            completed: false,
          },
          ...prev,
        ]);
      }

      if (input.salesOrderId) {
        recordLifecycleActivity(
          input.salesOrderId,
          "Sales Order",
          `issued ${sample.id}`,
          `${sample.id} sample issued; stock moved out of inventory.`
        );
      }

      scheduleSlipFollowUp(
        input.salesOrderId,
        input.expectedReturnDate,
        `Sample return follow-up for ${sample.id}`
      );
      return { sample };
    },
    [
      items,
      procurementState.storeStockByItem,
      procurementState.warehouseStockByItem,
      samples,
      recordLifecycleActivity,
      scheduleSlipFollowUp,
    ]
  );

  const returnSampleItems = React.useCallback(
    (input: {
      sampleId: string;
      date: string;
      remarks?: string;
      items: { itemId: string; warehouseQty: number; storeQty: number }[];
    }): { error?: string } => {
      const sample = samplesRef.current.find((s) => s.id === input.sampleId);
      if (!sample) return { error: `Sample ${input.sampleId} not found.` };

      const proc = procurementStateRef.current;
      let nextWh = { ...(proc.warehouseStockByItem ?? {}) };
      let nextSt = { ...(proc.storeStockByItem ?? {}) };
      const ledgerEntries: StockLedgerEntry[] = [];

      for (const ret of input.items) {
        if (items.find((item) => item.id === ret.itemId)?.maintainStock === false) {
          return { error: "Non-stock items cannot be issued or returned." };
        }
        const line = sample.items.find((l) => l.itemId === ret.itemId);
        if (!line) return { error: `Item ${ret.itemId} not found on ${input.sampleId}.` };
        const retTotal = ret.warehouseQty + ret.storeQty;
        const outstanding = line.qty - line.returnedQty - line.convertedQty - (line.finalOrderQty ?? 0);
        if (retTotal > outstanding) {
          return {
            error: `Cannot return ${retTotal}; only ${outstanding} sample units are outstanding.`,
          };
        }
        const res = applyLocationStockAddition(
          nextWh,
          nextSt,
          ret.itemId,
          ret.warehouseQty,
          ret.storeQty
        );
        if (res.error) return { error: res.error };
        nextWh = res.warehouseStock;
        nextSt = res.storeStock;
      }

      const updatedItems = sample.items.map((line) => {
        const ret = input.items.find((r) => r.itemId === line.itemId);
        if (!ret) return line;
        return { ...line, returnedQty: line.returnedQty + ret.warehouseQty + ret.storeQty };
      });
      const allReturned = updatedItems.every(
        (l) => l.returnedQty + l.convertedQty >= l.qty
      );
      const returnId = nextDocumentId(
        DOCUMENT_ID_PREFIXES.materialReturn,
        [
          ...deliveryChallansRef.current.flatMap((record) =>
            (record.returns ?? []).map((returnRecord) => returnRecord.id)
          ),
          ...samplesRef.current.flatMap((record) =>
            (record.returns ?? []).map((returnRecord) => returnRecord.id)
          ),
        ]
      );
      const returnRecord: MaterialMovementReturnRecord = {
        id: returnId,
        createdAt: new Date().toISOString(),
        type: "MR",
        sourceType: "Sample",
        sourceId: sample.id,
        salesOrderId: sample.salesOrderId,
        partyName: sample.partyName,
        date: input.date,
        items: input.items,
        remarks: input.remarks,
      };

      for (const ret of input.items) {
        const itemObj = items.find((i) => i.id === ret.itemId);
        const afterTotal = (nextWh[ret.itemId] ?? 0) + (nextSt[ret.itemId] ?? 0);
        if (ret.warehouseQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${ret.itemId}-SMP-RET-WH`,
            date: input.date,
            itemId: ret.itemId,
            itemCode: itemObj?.itemCode ?? ret.itemId,
            itemName: itemObj?.itemName ?? ret.itemId,
            location: "Warehouse",
            transactionType: "Sample Return",
            movementType: "Stock Inward",
            qty: ret.warehouseQty,
            previousQty: (nextWh[ret.itemId] ?? 0) - ret.warehouseQty,
            newQty: nextWh[ret.itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against Sample ${sample.id}`,
          });
        }
        if (ret.storeQty > 0) {
          ledgerEntries.push({
            id: `SL-${Date.now()}-${ret.itemId}-SMP-RET-ST`,
            date: input.date,
            itemId: ret.itemId,
            itemCode: itemObj?.itemCode ?? ret.itemId,
            itemName: itemObj?.itemName ?? ret.itemId,
            location: "Store",
            transactionType: "Sample Return",
            movementType: "Stock Inward",
            qty: ret.storeQty,
            previousQty: (nextSt[ret.itemId] ?? 0) - ret.storeQty,
            newQty: nextSt[ret.itemId] ?? 0,
            referenceId: returnId,
            remarks: input.remarks || `${returnId} against Sample ${sample.id}`,
          });
        }
      }

      setSamples((prev) =>
        prev.map((s) =>
          s.id === sample.id
            ? {
                ...s,
                status: allReturned ? "Returned" : "Partially Returned",
                items: updatedItems,
                returns: [...(s.returns ?? []), returnRecord],
              }
            : s
        )
      );
      setProcurementState((prev) => ({
        ...prev,
        warehouseStockByItem: nextWh,
        storeStockByItem: nextSt,
        stockByItem: Object.keys({ ...nextWh, ...nextSt }).reduce<Record<string, number>>(
          (acc, k) => {
            acc[k] = (nextWh[k] ?? 0) + (nextSt[k] ?? 0);
            return acc;
          },
          {}
        ),
        stockLedger: [...ledgerEntries, ...(prev.stockLedger ?? [])],
      }));
      return {};
    },
    [items, procurementState.storeStockByItem, procurementState.warehouseStockByItem, samples]
  );

  const convertSampleToSale = React.useCallback(
    (input: {
      sampleId: string;
      salesOrderId: string;
      items: { itemId: string; qty: number }[];
    }): { error?: string } => {
      const proc = procurementStateRef.current;
      const itemUoms = Object.fromEntries(items.map((i) => [i.id, i.uom]));
      const result = validateAndApplySampleConversion({
        samples: samplesRef.current,
        salesOrders: salesOrdersRef.current,
        fulfilledBySoItem: getFulfilledQtyByItem(proc, input.salesOrderId),
        itemUoms,
        input,
      });
      if (result.error) {
        return { error: result.error };
      }

      setSamples(result.samples);
      // Sample conversion updates sales fulfilment without deducting stock again
      setProcurementState((prev) => {
        let next = prev;
        for (const conv of input.items) {
          next = applyDcIssuance(
            next,
            input.salesOrderId,
            conv.itemId,
            conv.qty,
            undefined,
            true
          );
        }
        return next;
      });
      return {};
    },
    [items]
  );

  const recordFinancialTransaction = React.useCallback(
    (
      tx: Omit<FinancialTransactionRecord, "id">,
      pendingCreditNoteId?: string
    ): { transaction: FinancialTransactionRecord | null; error?: string } => {
      if (!Number.isFinite(tx.amount) || tx.amount <= 0) {
        return { transaction: null, error: "Amount must be greater than zero." };
      }
      if (pendingCreditNoteId) {
        const pending = filterLifecycleRecords(financialTransactionsRef.current, tx)
          .find((record) => record.id === pendingCreditNoteId);
        if (!pending || pending.type !== "Credit Note" || pending.status !== "Pending" ||
            tx.type !== "Credit Note" || tx.status !== "Finalized") {
          return { transaction: null, error: "This pending credit note is no longer available." };
        }
        const updated: FinancialTransactionRecord = {
          ...pending,
          amount: tx.amount,
          date: tx.date,
          mode: tx.mode,
          remarks: tx.remarks || pending.remarks,
          status: "Finalized",
        };
        setFinancialTransactions((prev) =>
          prev.map((record) => record.id === updated.id ? updated : record)
        );
        return { transaction: updated };
      }
      let prefix: string | undefined;
      if (tx.type === "Payment") prefix = DOCUMENT_ID_PREFIXES.received;
      if (tx.type === "Refund") prefix = DOCUMENT_ID_PREFIXES.refund;
      const created: FinancialTransactionRecord = {
        ...tx,
        createdAt: new Date().toISOString(),
        id: prefix
          ? nextDocumentId(
              prefix,
              financialTransactionsRef.current.map((record) => record.id)
            )
          : `FIN-${crypto.randomUUID()}`,
      };
      setFinancialTransactions((prev) => [created, ...prev]);
      return { transaction: created };
    },
    []
  );

  const finalizeFinancialAdjustment = React.useCallback((txId: string) => {
    setFinancialTransactions((prev) =>
      prev.map((t) => (t.id === txId ? { ...t, status: "Finalized" } : t))
    );
  }, []);

  const addFollowUp = React.useCallback(
    (fu: Omit<FollowUpRecord, "id">): FollowUpRecord => {
      const created: FollowUpRecord = { ...fu, id: `FU-${crypto.randomUUID()}` };
      setFollowUps((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const completeFollowUp = React.useCallback((id: string) => {
    setFollowUps((prev) =>
      prev.map((f) => (f.id === id ? { ...f, completed: true } : f))
    );
  }, []);

  const purchaseQueue = React.useMemo(
    () => {
      const nonStockIds = new Set(items.filter((item) => item.maintainStock === false).map((item) => item.id));
      return buildPurchaseQueue(procurementState).filter((row) => !nonStockIds.has(row.itemId));
    },
    [items, procurementState]
  );

  const saveQuotation = React.useCallback(
    (data: Omit<Quotation, "id">, existingId?: string): Quotation => {
      const records = quotationsRef.current;
      const existing = records.find((record) => record.id === existingId);
      const saved: Quotation = {
        ...existing,
        ...data,
        id: existingId ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.quotation,
          records.map((record) => record.id)
        ),
      };
      setQuotations(existing
        ? records.map((record) => record.id === existing.id ? saved : record)
        : [saved, ...records]
      );
      return saved;
    },
    [quotationsRef, setQuotations]
  );

  const allocateUserBudget = React.useCallback((userId: string, amount: number, date: string) => {
    const user = BUDGET_USERS.find((employee) => employee.id === userId);
    if (!user) return { error: "Select a user." };
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter a budget greater than zero." };

    const records = budgetAllocationsRef.current;
    const existing = records.find((budget) => budget.budgetUserId === userId && budget.status === "Active");
    if (existing) {
      if (existing.allocatedBudget === amount) return {};
      setBudgetAllocations((previous) => previous.map((budget) => budget.id === existing.id ? {
        ...budget,
        allocatedBudget: amount,
        revisions: [...budget.revisions, {
          id: nextDocumentId(`${budget.id}-REV`, budget.revisions.map((revision) => revision.id), 1),
          previousAmount: budget.allocatedBudget,
          newAmount: amount,
          reason: "User budget updated",
          date,
          revisedBy: "demo",
        }],
      } : budget));
    } else {
      setBudgetAllocations((previous) => [{
        id: nextDocumentId(DOCUMENT_ID_PREFIXES.budgetAllocation, previous.map((budget) => budget.id)),
        budgetUserId: userId,
        salesOrderId: "",
        customerName: "",
        salesExecutive: user.name,
        allocatedBudget: amount,
        allocationDate: date,
        status: "Active",
        revisions: [],
      }, ...previous]);
    }
    return {};
  }, [budgetAllocationsRef, setBudgetAllocations]);

  const recordUserExpense = React.useCallback((userId: string, input: Pick<ExpenseRecord, "date" | "category" | "amount" | "remarks">) => {
    if (!userId || !budgetAllocationsRef.current.some((budget) =>
      budget.budgetUserId === userId && budget.status === "Active"
    )) return { error: "Select a user with an active budget." };
    if (!input.date || !input.category.trim()) return { error: "Enter the expense date and category." };
    if (!Number.isFinite(input.amount) || input.amount <= 0) return { error: "Enter an expense amount greater than zero." };

    setExpenses((previous) => [{
      ...input,
      id: nextDocumentId(DOCUMENT_ID_PREFIXES.expense, previous.map((expense) => expense.id)),
      budgetUserId: userId,
      salesOrderId: "",
      category: input.category.trim(),
      remarks: input.remarks.trim(),
      status: "Active",
    }, ...previous]);
    return {};
  }, [budgetAllocationsRef, setExpenses]);

  const saveBudgetAllocation = React.useCallback(
    (input: {
      salesOrderId: string;
      customerName: string;
      salesExecutive: string;
      allocatedBudget: number;
      allocationDate: string;
      remarks?: string;
    }) => {
      if (!input.salesOrderId.trim()) {
        return { budget: null, error: "Please select a Sales Order." };
      }
      if (!Number.isFinite(input.allocatedBudget) || input.allocatedBudget < 0) {
        return { budget: null, error: "Allocated budget cannot be negative." };
      }
      const duplicate = budgetAllocationsRef.current.find(
        (b) => b.salesOrderId === input.salesOrderId && b.status === "Active"
      );
      if (duplicate) {
        return {
          budget: null,
          error: `An active budget (${duplicate.id}) already exists for ${input.salesOrderId}.`,
        };
      }
      const record: BudgetAllocationRecord = {
        id: nextDocumentId(
          DOCUMENT_ID_PREFIXES.budgetAllocation,
          budgetAllocationsRef.current.map((budget) => budget.id)
        ),
        salesOrderId: input.salesOrderId,
        customerName: input.customerName,
        salesExecutive: input.salesExecutive,
        allocatedBudget: input.allocatedBudget,
        allocationDate: input.allocationDate,
        remarks: input.remarks?.trim() || undefined,
        status: "Active",
        revisions: [],
      };
      setBudgetAllocations((prev) => [record, ...prev]);
      return { budget: record };
    },
    [budgetAllocationsRef, setBudgetAllocations]
  );

  const reviseBudgetAllocation = React.useCallback(
    (
      budgetId: string,
      newAmount: number,
      reason: string,
      revisedBy = "Sales Manager"
    ) => {
      if (!Number.isFinite(newAmount) || newAmount < 0) {
        return { error: "Revised budget cannot be negative." };
      }
      if (!reason.trim()) {
        return { error: "Please enter a revision reason." };
      }
      const today = new Date().toISOString().slice(0, 10);
      setBudgetAllocations((prev) =>
        prev.map((b) => {
          if (b.id !== budgetId) return b;
          return {
            ...b,
            allocatedBudget: newAmount,
            revisions: [
              ...b.revisions,
              {
                id: nextDocumentId(`${b.id}-REV`, b.revisions.map((revision) => revision.id), 1),
                previousAmount: b.allocatedBudget,
                newAmount,
                reason: reason.trim(),
                date: today,
                revisedBy,
              },
            ],
          };
        })
      );
      return {};
    },
    []
  );

  const saveExpense = React.useCallback(
    (input: {
      id?: string;
      salesOrderId: string;
      quotationId?: string;
      enquiryId?: string;
      date: string;
      category: string;
      amount: number;
      remarks: string;
    }) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        return { expense: null, error: "Expense amount must be greater than zero." };
      }
      if (!input.category.trim()) {
        return { expense: null, error: "Please select an expense category." };
      }
      const records = expensesRef.current;
      const existing = records.find((expense) => expense.id === input.id);
      const saved: ExpenseRecord = {
        ...existing,
        id: existing?.id ?? nextDocumentId(
          DOCUMENT_ID_PREFIXES.expense,
          records.map((expense) => expense.id)
        ),
        salesOrderId: input.salesOrderId,
        quotationId: input.quotationId,
        enquiryId: input.enquiryId,
        date: input.date,
        category: input.category,
        amount: input.amount,
        remarks: input.remarks.trim(),
        status: "Active",
      };
      setExpenses(existing
        ? records.map((expense) => expense.id === existing.id ? saved : expense)
        : [saved, ...records]
      );
      return { expense: saved };
    },
    []
  );

  const markSaleExpensePaid = React.useCallback((expenseId: string) => {
    const record = expensesRef.current.find((expense) => expense.id === expenseId);
    if (!record || record.budgetUserId || !(record.salesOrderId || record.quotationId || record.enquiryId) ||
      record.status !== "Active") {
      return { error: "This sale expense cannot be marked as paid." };
    }
    if (!record.paidOn) {
      const paidOn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
      setExpenses((previous) => previous.map((expense) => expense.id === expenseId ? { ...expense, paidOn } : expense));
    }
    return {};
  }, [expensesRef, setExpenses]);

  const cancelExpense = React.useCallback((expenseId: string) => {
    setExpenses((prev) =>
      prev.map((e) =>
        e.id === expenseId ? { ...e, status: "Cancelled" } : e
      )
    );
  }, []);

  const resetDemoData = React.useCallback(() => {
    const empty = buildEmptyPersistedState();
    try {
      window.localStorage.setItem(STORAGE_KEY, serializePersistedState(empty));
    } catch {
      return false;
    }
    setNotifications([]);
    setActivitiesByRecord({});
    setLeads(empty.leads);
    setCustomers(empty.customers);
    setSuppliers(empty.suppliers);
    setEnquiries(empty.enquiries);
    setSalesOrders(empty.salesOrders);
    setDeliveryChallans(empty.deliveryChallans);
    setSamples(empty.samples);
    setFinancialTransactions(empty.financialTransactions);
    setFollowUps(empty.followUps);
    setFinalOrders(empty.finalOrders);
    setProcurementState(empty.procurementState);
    setQuotations(empty.quotations);
    setItems(empty.items);
    setPriceListLastUpdated(empty.priceListLastUpdated);
    setBudgetAllocations(empty.budgetAllocations);
    setExpenses(empty.expenses);
    return true;
  }, []);

  // Resolve the browser snapshot before exposing any sample records.
  React.useEffect(() => {
    let saved: PersistedCrmState | null = null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = parsePersistedState(raw);
        if (parsed) saved = removeLegacySampleRecords(parsed);
      }
    } catch {
      // Storage can be unavailable in a restricted browser.
    }

    const fallback = buildEmptyPersistedState();
    const rows = <T,>(stored: T[] | undefined, defaults: T[]) =>
      Array.isArray(stored) ? stored : defaults;

    setLeads(rows(saved?.leads, fallback.leads));
    setCustomers(rows(saved?.customers, fallback.customers));
    setSuppliers(rows(saved?.suppliers, fallback.suppliers));
    setEnquiries(rows(saved?.enquiries, fallback.enquiries));
    setFinalOrders(rows(saved?.finalOrders, fallback.finalOrders));
    const procurement = saved?.procurementState ?? fallback.procurementState;
    setProcurementState(reconcileStockDemand(
      { ...procurement, facilities: procurement.facilities ?? defaultFacilities },
      rows(saved?.items, fallback.items),
      rows(saved?.salesOrders, fallback.salesOrders),
      rows(saved?.quotations, fallback.quotations),
      rows(saved?.finalOrders, fallback.finalOrders)
    ));
    setQuotations(rows(saved?.quotations, fallback.quotations));
    setSalesOrders(rows(saved?.salesOrders, fallback.salesOrders));
    setDeliveryChallans(rows(saved?.deliveryChallans, fallback.deliveryChallans));
    setSamples(rows(saved?.samples, fallback.samples));
    setFinancialTransactions(rows(saved?.financialTransactions, fallback.financialTransactions));
    setFollowUps(rows(saved?.followUps, fallback.followUps));
    setItems(rows(saved?.items, fallback.items));
    setPriceListLastUpdated(typeof saved?.priceListLastUpdated === "string"
      ? saved.priceListLastUpdated
      : fallback.priceListLastUpdated
    );
    setBudgetAllocations(rows(saved?.budgetAllocations, fallback.budgetAllocations));
    setExpenses(rows(saved?.expenses, fallback.expenses));
    setNotifications(rows(saved?.notifications, fallback.notifications ?? []));
    setActivitiesByRecord(saved?.activitiesByRecord ?? fallback.activitiesByRecord ?? {});
    setHydrated(true);
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedCrmState = {
        demoDataCleared: true,
        leads,
        customers,
        suppliers,
        enquiries,
        finalOrders,
        procurementState,
        quotations,
        salesOrders,
        deliveryChallans,
        samples,
        financialTransactions,
        followUps,
        items,
        priceListLastUpdated,
        budgetAllocations,
        expenses,
        notifications,
        activitiesByRecord,
      };
      window.localStorage.setItem(STORAGE_KEY, serializePersistedState(payload));
    } catch {
      // ignore quota errors
    }
  }, [
    hydrated,
    leads,
    customers,
    suppliers,
    enquiries,
    finalOrders,
    procurementState,
    quotations,
    salesOrders,
    deliveryChallans,
    samples,
    financialTransactions,
    followUps,
    items,
    priceListLastUpdated,
    budgetAllocations,
    expenses,
    notifications,
    activitiesByRecord,
  ]);

  const saveFacility = React.useCallback((facility: InventoryFacility) => {
    setProcurementState((previous) => ({
      ...previous,
      facilities: {
        ...(previous.facilities ?? defaultFacilities),
        [facility.id]: facility,
      },
    }));
  }, [setProcurementState]);

  return (
    <CrmStoreContext.Provider
      value={{
        hydrated,
        facilities: procurementState.facilities ?? defaultFacilities,
        saveFacility,
        leads,
        customers,
        suppliers,
        enquiries,
        quotations,
        salesOrders,
        deliveryChallans,
        samples,
        financialTransactions,
        followUps,
        items,
        stockItems,
        mockItems,
        finalOrders,
        stockByItem: procurementState.stockByItem,
        warehouseStockByItem: procurementState.warehouseStockByItem ?? {},
        storeStockByItem: procurementState.storeStockByItem ?? {},
        editablePurchaseList: procurementState.editableRows,
        purchaseQueue,
        purchaseOrders: procurementState.purchaseOrders,
        poAllocations: procurementState.allocations,
        grns: procurementState.grns ?? [],
        reconciliations: procurementState.reconciliations ?? [],
        stockLedger: procurementState.stockLedger ?? [],
        budgetAllocations,
        expenses,
        submittedPurchaseList: procurementState.submittedItems,
        notifications,
        activitiesByRecord,
        saveLead,
        saveCustomer,
        saveSupplier,
        saveEnquiry,
        saveQuotation,
        saveItem,
        priceListLastUpdated,
        updateItemDlp,
        bulkUpdateItemDlps,
        addFinalOrder,
        updateFinalOrderTallyInvoice,
        submitFinalOrder,
        updateEditablePurchaseListRow,
        addManualPurchaseListRow,
        removeEditablePurchaseListRow,
        submitPurchaseListSelectionAction,
        createPurchaseOrderFromQueueAction,
        cancelPurchaseQueueItemsAction,
        updatePurchaseOrder,
        addPurchaseOrderRemarkAction,
        recordGrnInward,
        saveGrnDraftAction,
        submitGrnAction,
        cancelGrnAction,
        saveReconciliationDraftAction,
        submitReconciliationAction,
        allocateUserBudget,
        recordUserExpense,
        saveBudgetAllocation,
        reviseBudgetAllocation,
        saveExpense,
        cancelExpense,
        markSaleExpensePaid,
        resetDemoData,
        saveSalesOrder,
        createDeliveryChallan,
        updateSlipPaymentStatus,
        returnDeliveryChallanItems,
        returnItemsAcrossSources,
        reviseDeliveryChallan,
        createFinalOrderFromDcs,
        previewFinalOrder,
        createSample,
        returnSampleItems,
        convertSampleToSale,
        recordFinancialTransaction,
        finalizeFinancialAdjustment,
        addFollowUp,
        completeFollowUp,
        recordSalesOrderChange,
        recordDcIssuance,
        recordDcReturn,
        addNotification,
        markAllNotificationsRead,
        toggleNotificationRead,
        deleteNotification,
        addActivity,
        recordLifecycleActivity,
        updateActivityOutcome,
      }}
    >
      {children}
    </CrmStoreContext.Provider>
  );
}

export function useCrmStore() {
  const ctx = React.useContext(CrmStoreContext);
  if (!ctx) {
    throw new Error("useCrmStore must be used within CrmStoreProvider");
  }
  return ctx;
}
