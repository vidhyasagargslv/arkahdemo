import { createDefaultFacilities } from "./inventory-facilities";
import { initialCustomers, type Customer } from "./customers-data";
import { initialEnquiries, type Enquiry } from "./enquiries-data";
import { initialItems, type Item } from "./items-data";
import { initialLeads, type Lead } from "./leads-data";
import { initialSuppliers, type Supplier } from "./suppliers-data";
import type { Quotation } from "./quotations-data";
import {
  reconcilePurchaseList,
  type ProcurementState,
} from "./procurement-engine";
import type {
  BudgetAllocationRecord,
  DeliveryChallanRecord,
  ExpenseRecord,
  FinalOrderRecord,
  FinancialTransactionRecord,
  FollowUpRecord,
  SalesOrderRecord,
  SampleRecord,
} from "./sales-lifecycle-engine";

export const INITIAL_FINAL_ORDERS: FinalOrderRecord[] = [
  {
    id: "FO-001",
    salesOrderId: "SO-001",
    quotationId: "QTN-001",
    partyName: "Studio Axis Architects",
    salesExecutive: "Vikram Desai",
    date: "2026-11-24",
    status: "Draft",
  },
  {
    id: "FO-002",
    salesOrderId: "SO-003",
    quotationId: "QTN-003",
    partyName: "Priya Nair",
    salesExecutive: "Neha Kulkarni",
    date: "2026-11-29",
    status: "Draft",
  },
  {
    id: "FO-003",
    salesOrderId: "SO-006",
    quotationId: "QTN-005",
    partyName: "Apex Commercial Towers",
    salesExecutive: "Siddharth Rao",
    date: "2026-12-01",
    status: "Draft",
  },
];

export const INITIAL_PROCUREMENT_STATE: ProcurementState = reconcilePurchaseList({
  stockByItem: {
    "ITEM-001": 145,
    "ITEM-002": 98,
    "ITEM-003": 290,
  },
  warehouseStockByItem: {
    "ITEM-001": 100,
    "ITEM-002": 68,
    "ITEM-003": 200,
  },
  storeStockByItem: {
    "ITEM-001": 45,
    "ITEM-002": 30,
    "ITEM-003": 90,
  },
  salesOrders: [
    {
      id: "SO-002",
      customerExecutive: "Vertex Hospitality Group · Siddharth Rao",
      status: "Confirmed",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          orderedQty: 100,
          deliveredQty: 0,
        },
      ],
    },
    {
      id: "SO-006",
      customerExecutive: "Apex Commercial Towers · Siddharth Rao",
      status: "Confirmed",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          orderedQty: 70,
          deliveredQty: 0,
        },
      ],
    },
    {
      id: "SO-005",
      customerExecutive: "Oberoi Residences · Vikram Desai",
      status: "Confirmed",
      items: [
        {
          itemId: "ITEM-002",
          itemCode: "871869967456",
          itemName: "COB Spotlight 12W Warm White",
          orderedQty: 110,
          deliveredQty: 0,
        },
      ],
    },
  ],
  editableRows: [
    {
      id: "PL-001",
      itemId: "ITEM-001",
      itemCode: "871869967123",
      itemName: "LED Panel Light 18W",
      outstandingSoQty: 170,
      availableStock: 145,
      requiredQty: 25,
      orderQty: "25",
      supplier: "",
      plant: "INH6",
      createdBy: "Sales Order",
      customerExecutive: "Vertex Hospitality Group · Siddharth Rao",
      sourceType: "Sales Order",
      createdAt: "02 Dec 2026, 10:15 AM",
      updatedAt: "02 Dec 2026, 10:15 AM",
    },
    {
      id: "PL-002",
      itemId: "ITEM-002",
      itemCode: "871869967456",
      itemName: "COB Spotlight 12W Warm White",
      outstandingSoQty: 110,
      availableStock: 98,
      requiredQty: 12,
      orderQty: "15",
      orderQtyManuallyEdited: true,
      supplier: "",
      plant: "INSB",
      createdBy: "Sales Order",
      customerExecutive: "Oberoi Residences · Vikram Desai",
      sourceType: "Sales Order",
      createdAt: "02 Dec 2026, 11:30 AM",
      updatedAt: "02 Dec 2026, 11:45 AM",
    },
    {
      id: "PL-003",
      itemId: "ITEM-003",
      itemCode: "ARK-STR-24V",
      itemName: "LED Strip 24V",
      outstandingSoQty: 0,
      availableStock: 290,
      requiredQty: 0,
      orderQty: "50",
      orderQtyManuallyEdited: true,
      supplier: "",
      plant: "Trade",
      createdBy: "Manual",
      customerExecutive: "—",
      sourceType: "Manual",
      createdAt: "02 Dec 2026, 12:10 PM",
      updatedAt: "02 Dec 2026, 12:10 PM",
    },
  ],
  submittedItems: [],
  purchaseOrders: [],
  allocations: [],
  grns: [
    {
      id: "GRN-001",
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-2401",
      invoiceDate: "2026-12-03",
      items: [
        {
          lineId: "GRN-001-L1",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 15,
          storeQty: 10,
        },
        {
          lineId: "GRN-001-L2",
          itemId: "ITEM-002",
          itemCode: "871869967456",
          itemName: "COB Spotlight 12W Warm White",
          warehouseQty: 5,
          storeQty: 10,
        },
        {
          lineId: "GRN-001-L3",
          itemId: "ITEM-003",
          itemCode: "ARK-STR-24V",
          itemName: "LED Strip 24V",
          warehouseQty: 10,
          storeQty: 15,
        },
      ],
      remarks: "Received in good condition.",
      entryMethod: "Manual",
      createdBy: "Store Manager",
      status: "Submitted",
      stockApplied: true,
    },
    {
      id: "GRN-002",
      date: "2026-12-03",
      supplier: "Wipro Lighting",
      invoiceNo: "INV-0812",
      invoiceDate: "2026-12-03",
      items: [
        {
          lineId: "GRN-002-L1",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 20,
          storeQty: 10,
        },
        {
          lineId: "GRN-002-L2",
          itemId: "ITEM-003",
          itemCode: "ARK-STR-24V",
          itemName: "LED Strip 24V",
          warehouseQty: 10,
          storeQty: 10,
        },
      ],
      entryMethod: "Attach",
      attachmentName: "Wipro_INV-0812.pdf",
      createdBy: "Store Manager",
      status: "Submitted",
      stockApplied: true,
    },
    {
      id: "GRN-003",
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-2405",
      invoiceDate: "2026-12-03",
      items: [
        {
          lineId: "GRN-003-L1",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 25,
          storeQty: 15,
        },
        {
          lineId: "GRN-003-L2",
          itemId: "ITEM-002",
          itemCode: "871869967456",
          itemName: "COB Spotlight 12W Warm White",
          warehouseQty: 15,
          storeQty: 10,
        },
        {
          lineId: "GRN-003-L3",
          itemId: "ITEM-003",
          itemCode: "ARK-STR-24V",
          itemName: "LED Strip 24V",
          warehouseQty: 10,
          storeQty: 5,
        },
      ],
      remarks: "Pending final warehouse bin verification.",
      entryMethod: "Capture",
      createdBy: "Store Manager",
      status: "Draft",
      stockApplied: false,
    },
  ],
  reconciliations: [
    {
      id: "REC-001",
      date: "2026-12-02",
      items: [
        {
          lineId: "REC-001-L1",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          systemQty: 102,
          actualQty: 100,
          adjustmentQty: -2,
          remarks: "Physical stock count mismatch during audit",
        },
        {
          lineId: "REC-001-L2",
          itemId: "ITEM-002",
          itemCode: "871869967456",
          itemName: "COB Spotlight 12W Warm White",
          uom: "PCS",
          location: "Store",
          systemQty: 27,
          actualQty: 30,
          adjustmentQty: 3,
          remarks: "Excess unrecorded shelf stock identified",
        },
      ],
      createdBy: "Store Manager",
      status: "Submitted",
      stockApplied: true,
    },
    {
      id: "REC-002",
      date: "2026-12-03",
      items: [
        {
          lineId: "REC-002-L1",
          itemId: "ITEM-003",
          itemCode: "ARK-STR-24V",
          itemName: "LED Strip 24V",
          uom: "Meter",
          location: "Warehouse",
          systemQty: 200,
          actualQty: 195,
          adjustmentQty: -5,
          remarks: "Damaged reel trimmed during inspection",
        },
      ],
      createdBy: "Store Manager",
      status: "Draft",
      stockApplied: false,
    },
  ],
  stockLedger: [
    {
      id: "LED-0002",
      date: "2026-12-02",
      transactionType: "Stock Reconciliation",
      referenceId: "REC-001",
      itemId: "ITEM-002",
      itemCode: "871869967456",
      itemName: "COB Spotlight 12W Warm White",
      location: "Store",
      movementType: "Stock Inward",
      qty: 3,
      previousQty: 27,
      newQty: 30,
      remarks: "Excess unrecorded shelf stock identified",
    },
    {
      id: "LED-0001",
      date: "2026-12-02",
      transactionType: "Stock Reconciliation",
      referenceId: "REC-001",
      itemId: "ITEM-001",
      itemCode: "871869967123",
      itemName: "LED Panel Light 18W",
      location: "Warehouse",
      movementType: "Stock Outward",
      qty: 2,
      previousQty: 102,
      newQty: 100,
      remarks: "Physical stock count mismatch during audit",
    },
  ],
  nextBatchSeq: 1,
  nextPoSeq: 1,
  nextRowSeq: 4,
  nextAllocSeq: 1,
  nextGrnSeq: 4,
  nextReconSeq: 3,
  nextLedgerSeq: 3,
});

export const INITIAL_BUDGET_ALLOCATIONS: BudgetAllocationRecord[] = [
  {
    id: "BGT-001",
    salesOrderId: "SO-002",
    customerName: "Vertex Hospitality Group",
    salesExecutive: "Siddharth Rao",
    allocatedBudget: 25000,
    allocationDate: "2026-12-01",
    remarks: "Site installation & logistics allowance",
    status: "Active",
    revisions: [],
  },
];

export const INITIAL_EXPENSES: ExpenseRecord[] = [
  {
    id: "EXP-001",
    salesOrderId: "SO-002",
    date: "2026-12-02",
    category: "Freight & Logistics",
    amount: 8500,
    remarks: "Tempo dispatch to site",
    status: "Active",
  },
];

export const INITIAL_SALES_ORDERS: SalesOrderRecord[] = [
  {
    id: "SO-002",
    quotationId: "QTN-002",
    partyName: "Vertex Hospitality Group",
    salesExecutive: "Siddharth Rao",
    date: "2026-11-26",
    status: "Confirmed",
    items: [
      { id: "so2-1", itemId: "ITEM-001", qty: 100, rate: 480 },
    ],
  },
  {
    id: "SO-004",
    quotationId: "",
    partyName: "Lumina Interiors Pvt Ltd",
    salesExecutive: "Ananya Sharma",
    date: "2026-11-30",
    status: "Draft",
    items: [
      { id: "so4-1", itemId: "ITEM-002", qty: 20, rate: 360 },
    ],
  },
  {
    id: "SO-005",
    quotationId: "QTN-004",
    partyName: "Oberoi Residences",
    salesExecutive: "Vikram Desai",
    date: "2026-12-01",
    status: "Confirmed",
    items: [
      { id: "so5-1", itemId: "ITEM-002", qty: 110, rate: 360 },
    ],
  },
  {
    id: "SO-006",
    quotationId: "QTN-005",
    partyName: "Apex Commercial Towers",
    salesExecutive: "Siddharth Rao",
    date: "2026-12-01",
    status: "Confirmed",
    items: [
      { id: "so6-1", itemId: "ITEM-001", qty: 70, rate: 480 },
    ],
  },
  {
    id: "SO-007",
    quotationId: "",
    partyName: "Kiran Deshmukh",
    salesExecutive: "Neha Kulkarni",
    date: "2026-12-02",
    status: "Draft",
    items: [
      { id: "so7-1", itemId: "ITEM-003", qty: 15, rate: 250 },
    ],
  },
];

export const CRM_STORAGE_KEY = "arkah-lighting-erp-state-v1";

export interface PersistedActivityItem {
  id: string;
  author: string;
  stage?: "Enquiry" | "Quotation" | "Sales Order" | "Final Order";
  interactionType?: "Call" | "Chat" | "Meet" | "Visit" | "Mail";
  action: string;
  dateLabel: string;
  timeLabel: string;
  timestampMs: number;
  enteredAtMs?: number;
  note?: string;
  isFollowUp?: boolean;
  outcome?: "Success" | "Failure";
}

export interface PersistedNotification {
  id: string;
  author?: string;
  title: string;
  message: string;
  stage?: string;
  recordId?: string;
  activityId?: string;
  href?: string;
  time: string;
  read: boolean;
}

export type PersistedCrmState = {
  demoDataCleared?: boolean;
  leads: Lead[];
  customers: Customer[];
  suppliers: Supplier[];
  enquiries: Enquiry[];
  finalOrders: FinalOrderRecord[];
  procurementState: ProcurementState;
  quotations: Quotation[];
  salesOrders: SalesOrderRecord[];
  deliveryChallans: DeliveryChallanRecord[];
  samples: SampleRecord[];
  financialTransactions: FinancialTransactionRecord[];
  followUps: FollowUpRecord[];
  items: Item[];
  priceListLastUpdated: string;
  budgetAllocations: BudgetAllocationRecord[];
  expenses: ExpenseRecord[];
  notifications?: PersistedNotification[];
  activitiesByRecord?: Record<string, PersistedActivityItem[]>;
};

export function buildInitialQuotations(): Quotation[] {
  return initialEnquiries
    .filter((e) => e.status === "Submitted")
    .map((e, idx) => ({
      id: `QTN-${String(idx + 1).padStart(3, "0")}`,
      enquiryId: e.id,
      partyName: e.partyName,
      salesExecutive: e.salesExecutive,
      date: e.date,
      status: "Draft" as const,
    }));
}

/** Seed snapshot for a browser that has not reset its demo data. */
export function buildSeedPersistedState(): PersistedCrmState {
  return {
    leads: initialLeads,
    customers: initialCustomers,
    suppliers: initialSuppliers,
    enquiries: initialEnquiries,
    finalOrders: INITIAL_FINAL_ORDERS,
    procurementState: INITIAL_PROCUREMENT_STATE,
    quotations: buildInitialQuotations(),
    salesOrders: INITIAL_SALES_ORDERS,
    deliveryChallans: [],
    samples: [],
    financialTransactions: [],
    followUps: [],
    items: initialItems,
    priceListLastUpdated: "01 Dec 2026, 05:30 PM",
    budgetAllocations: INITIAL_BUDGET_ALLOCATIONS,
    expenses: INITIAL_EXPENSES,
    notifications: [],
    activitiesByRecord: {},
  };
}

export function buildEmptyPersistedState(): PersistedCrmState {
  return {
    demoDataCleared: true,
    leads: [],
    customers: [],
    suppliers: [],
    enquiries: [],
    finalOrders: [],
    procurementState: {
      facilities: createDefaultFacilities(),
      stockByItem: {},
      warehouseStockByItem: {},
      storeStockByItem: {},
      salesOrders: [],
      editableRows: [],
      submittedItems: [],
      purchaseOrders: [],
      allocations: [],
      grns: [],
      reconciliations: [],
      stockLedger: [],
      nextBatchSeq: 1,
      nextPoSeq: 1,
      nextRowSeq: 1,
      nextAllocSeq: 1,
      nextGrnSeq: 1,
      nextReconSeq: 1,
      nextLedgerSeq: 1,
    },
    quotations: [],
    salesOrders: [],
    deliveryChallans: [],
    samples: [],
    financialTransactions: [],
    followUps: [],
    items: [],
    priceListLastUpdated: "",
    budgetAllocations: [],
    expenses: [],
    notifications: [],
    activitiesByRecord: {},
  };
}

/** Remove untouched legacy fixtures while retaining records linked to real work. */
export function removeLegacySampleRecords(state: PersistedCrmState): PersistedCrmState {
  if (state.demoDataCleared) return state;

  const seed = buildSeedPersistedState();
  const result = { ...state, demoDataCleared: true };
  const procurement = { ...state.procurementState };
  result.procurementState = procurement;
  const candidates = new Set<object>();
  const references = new Set<string>();

  function collectReferences(value: unknown) {
    if (typeof value === "string") {
      if (value) references.add(value);
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(collectReferences);
    }
  }

  function inspect<T>(records: T[] | undefined, fixtures: T[] | undefined) {
    if (!Array.isArray(records)) return;
    const knownFixtures = new Set((fixtures ?? []).map((record) => JSON.stringify(record)));
    for (const record of records) {
      if (record && typeof record === "object" && knownFixtures.has(JSON.stringify(record))) {
        candidates.add(record);
      } else {
        collectReferences(record);
      }
    }
  }

  const recordLists = [
    "leads", "customers", "suppliers", "enquiries", "finalOrders", "quotations",
    "salesOrders", "deliveryChallans", "samples", "financialTransactions",
    "followUps", "items", "budgetAllocations", "expenses",
  ] as const;
  const procurementLists = [
    "salesOrders", "editableRows", "submittedItems", "purchaseOrders",
    "allocations", "grns", "reconciliations", "stockLedger",
  ] as const;

  for (const key of recordLists) inspect<object>(result[key], seed[key]);
  for (const key of procurementLists) {
    inspect<object>(procurement[key], seed.procurementState[key]);
  }

  const stockMaps = ["stockByItem", "warehouseStockByItem", "storeStockByItem"] as const;
  for (const key of stockMaps) {
    for (const [id, qty] of Object.entries(procurement[key] ?? {})) {
      if (qty !== seed.procurementState[key]?.[id]) references.add(id);
    }
  }

  // Follow references transitively so preserving a document also preserves
  // its linked master records, upstream documents and stock.
  let retained = true;
  while (retained) {
    retained = false;
    for (const candidate of candidates) {
      const record = candidate as {
        id?: string; name?: string; poId?: string; sourceRef?: string;
      };
      if ([record.id, record.name, record.poId, record.sourceRef].some(
        (value) => value !== undefined && references.has(value)
      )) {
        candidates.delete(candidate);
        collectReferences(candidate);
        retained = true;
      }
    }
  }

  function strip<T, K extends keyof T>(target: T, key: K) {
    const records = target[key];
    if (Array.isArray(records)) {
      target[key] = records.filter((record) => !candidates.has(record)) as T[K];
    }
  }

  for (const key of recordLists) strip(result, key);
  for (const key of procurementLists) strip(procurement, key);
  for (const key of stockMaps) {
    const values = procurement[key];
    if (values) {
      procurement[key] = Object.fromEntries(Object.entries(values).filter(
        ([id, qty]) => references.has(id) || qty !== seed.procurementState[key]?.[id]
      ));
    }
  }

  if ((result.items ?? []).length === 0 && state.priceListLastUpdated === seed.priceListLastUpdated) {
    result.priceListLastUpdated = "";
  }
  return result;
}

export function serializePersistedState(state: PersistedCrmState): string {
  return JSON.stringify(state);
}

/** Parses provider localStorage payload without reapplying stock movements. */
export function parsePersistedState(raw: string): PersistedCrmState | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed as PersistedCrmState;
  } catch {
    return null;
  }
}

export function getFulfilledQtyByItem(
  procurementState: ProcurementState,
  salesOrderId: string
): Record<string, number> {
  const so = procurementState.salesOrders.find((s) => s.id === salesOrderId);
  if (!so) return {};
  const result: Record<string, number> = {};
  for (const line of so.items) {
    result[line.itemId] = line.deliveredQty;
  }
  return result;
}
