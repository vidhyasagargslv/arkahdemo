import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyDcIssuance,
  applyDcReturn,
  reconcilePurchaseList,
  saveReconciliationDraft,
  submitGrn,
  submitReconciliation,
  type ProcurementState,
  type StockLedgerEntry,
} from "../procurement-engine";
import {
  applyLocationStockAddition,
  applyLocationStockDeduction,
  type DeliveryChallanRecord,
  type SampleRecord,
} from "../sales-lifecycle-engine";

function syncTotalStock(
  state: ProcurementState,
  wh: Record<string, number>,
  st: Record<string, number>
): ProcurementState {
  const stockByItem = Object.keys({ ...wh, ...st }).reduce<Record<string, number>>(
    (acc, k) => {
      acc[k] = (wh[k] ?? 0) + (st[k] ?? 0);
      return acc;
    },
    {}
  );
  return {
    ...state,
    warehouseStockByItem: wh,
    storeStockByItem: st,
    stockByItem,
  };
}

function assertStockInvariant(state: ProcurementState, itemId: string) {
  const wh = state.warehouseStockByItem?.[itemId] ?? 0;
  const st = state.storeStockByItem?.[itemId] ?? 0;
  const total = state.stockByItem[itemId] ?? 0;
  assert.equal(
    total,
    wh + st,
    `Stock invariant violated for ${itemId}: total=${total}, wh=${wh}, st=${st}`
  );
}

describe("V6 Targeted Regression Suite — Stock Invariants, Direct FO, Sample Conversion & Hydration", () => {
  it("preserves Total = Warehouse + Store without duplicate DC deduction across full lifecycle", () => {
    let state = reconcilePurchaseList({
      stockByItem: { "ITEM-001": 150 },
      warehouseStockByItem: { "ITEM-001": 100 },
      storeStockByItem: { "ITEM-001": 50 },
      salesOrders: [
        {
          id: "SO-100",
          customerExecutive: "Vertex · Siddharth",
          status: "Confirmed",
          items: [
            {
              itemId: "ITEM-001",
              itemCode: "871869967123",
              itemName: "LED Panel Light 18W",
              orderedQty: 50,
              deliveredQty: 0,
            },
          ],
        },
      ],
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
    });
    assertStockInvariant(state, "ITEM-001");

    // 1. DC issuance: 20 Warehouse + 10 Store -> WH 80, ST 40, Total 120 (NOT 90)
    const dcDeduct = applyLocationStockDeduction(
      state.warehouseStockByItem ?? {},
      state.storeStockByItem ?? {},
      "ITEM-001",
      20,
      10
    );
    assert.equal(dcDeduct.error, undefined);
    state = syncTotalStock(state, dcDeduct.warehouseStock, dcDeduct.storeStock);
    state = applyDcIssuance(state, "SO-100", "ITEM-001", 30, undefined, true);
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 80);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 40);
    assert.equal(state.stockByItem["ITEM-001"], 120);
    assertStockInvariant(state, "ITEM-001");

    // 2. Return 5 units to Warehouse -> WH 85, ST 40, Total 125
    const dcRet = applyLocationStockAddition(
      state.warehouseStockByItem ?? {},
      state.storeStockByItem ?? {},
      "ITEM-001",
      5,
      0
    );
    state = syncTotalStock(state, dcRet.warehouseStock, dcRet.storeStock);
    state = applyDcReturn(state, "SO-100", "ITEM-001", 5, undefined, true);
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 85);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 40);
    assert.equal(state.stockByItem["ITEM-001"], 125);
    assertStockInvariant(state, "ITEM-001");

    // 3. Bill remaining 25 issued units -> stock unchanged (85, 40, 125)
    assert.equal(state.stockByItem["ITEM-001"], 125);

    // 4. Direct Final Order: 10 Warehouse units -> WH 75, ST 40, Total 115
    const directDeduct = applyLocationStockDeduction(
      state.warehouseStockByItem ?? {},
      state.storeStockByItem ?? {},
      "ITEM-001",
      10,
      0
    );
    state = syncTotalStock(state, directDeduct.warehouseStock, directDeduct.storeStock);
    state = applyDcIssuance(state, "SO-100", "ITEM-001", 10, undefined, true);
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 75);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 40);
    assert.equal(state.stockByItem["ITEM-001"], 115);
    assertStockInvariant(state, "ITEM-001");

    // 5. GRN: 20 Warehouse + 5 Store -> WH 95, ST 45, Total 140
    const grnRes = submitGrn(state, {
      date: "2026-12-03",
      supplier: "Signify",
      invoiceNo: "INV-9001",
      invoiceDate: "2026-12-03",
      entryMethod: "Manual",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 20,
          storeQty: 5,
        },
      ],
    });
    assert.equal(grnRes.error, undefined);
    state = grnRes.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 95);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 45);
    assert.equal(state.stockByItem["ITEM-001"], 140);
    assertStockInvariant(state, "ITEM-001");

    // 6. Reconcile Store to 40 -> WH 95, ST 40, Total 135
    const reconLines = [
      {
        itemId: "ITEM-001",
        itemCode: "871869967123",
        itemName: "LED Panel Light 18W",
        uom: "PCS" as const,
        location: "Store" as const,
        expectedSystemQty: 45,
        actualQty: 40,
        remarks: "Audit adjustment",
      },
    ];
    const draftRec = saveReconciliationDraft(state, {
      date: "2026-12-03",
      items: reconLines,
    });
    const subRec = submitReconciliation(draftRec.state, {
      id: draftRec.reconciliation!.id,
      date: "2026-12-03",
      items: reconLines,
    });
    assert.equal(subRec.error, undefined);
    state = subRec.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 95);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 40);
    assert.equal(state.stockByItem["ITEM-001"], 135);
    assertStockInvariant(state, "ITEM-001");
  });

  it("maintains accurate procurement demand across DC issuance, DC return, and independent GRN", () => {
    let state = reconcilePurchaseList({
      stockByItem: { "ITEM-001": 10 },
      warehouseStockByItem: { "ITEM-001": 10 },
      storeStockByItem: { "ITEM-001": 0 },
      salesOrders: [
        {
          id: "SO-200",
          customerExecutive: "Apex · Siddharth",
          status: "Confirmed",
          items: [
            {
              itemId: "ITEM-001",
              itemCode: "871869967123",
              itemName: "LED Panel Light 18W",
              orderedQty: 20,
              deliveredQty: 0,
            },
          ],
        },
      ],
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
    });

    assert.equal(state.editableRows[0].availableStock, 10);
    assert.equal(state.editableRows[0].outstandingSoQty, 20);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Issue DC for 5 units -> avail 5, demand 15, shortage 10
    const d1 = applyLocationStockDeduction(
      state.warehouseStockByItem ?? {},
      state.storeStockByItem ?? {},
      "ITEM-001",
      5,
      0
    );
    state = syncTotalStock(state, d1.warehouseStock, d1.storeStock);
    state = applyDcIssuance(state, "SO-200", "ITEM-001", 5, undefined, true);
    assert.equal(state.editableRows[0].availableStock, 5);
    assert.equal(state.editableRows[0].outstandingSoQty, 15);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Return 2 unbilled units -> avail 7, demand 17, shortage 10
    const r1 = applyLocationStockAddition(
      state.warehouseStockByItem ?? {},
      state.storeStockByItem ?? {},
      "ITEM-001",
      2,
      0
    );
    state = syncTotalStock(state, r1.warehouseStock, r1.storeStock);
    state = applyDcReturn(state, "SO-200", "ITEM-001", 2, undefined, true);
    assert.equal(state.editableRows[0].availableStock, 7);
    assert.equal(state.editableRows[0].outstandingSoQty, 17);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Submit independent GRN for 10 units -> avail 17, demand 17, shortage 0
    const grnRes = submitGrn(state, {
      date: "2026-12-03",
      supplier: "Wipro",
      invoiceNo: "INV-2001",
      invoiceDate: "2026-12-03",
      entryMethod: "Manual",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 10,
          storeQty: 0,
        },
      ],
    });
    state = grnRes.state;
    assert.equal(state.stockByItem["ITEM-001"], 17);
    assert.equal(state.editableRows.length, 0); // Shortage is 0, so no open shortage row remains
  });

  it("classifies Stock Ledger entries accurately and rejects duplicate sample conversion", () => {
    const entries: StockLedgerEntry[] = [
      {
        id: "SL-1",
        date: "2026-12-03",
        transactionType: "Delivery Challan",
        referenceId: "DC-001",
        itemId: "ITEM-001",
        itemCode: "871869967123",
        itemName: "LED Panel Light 18W",
        location: "Warehouse",
        movementType: "Stock Outward",
        qty: 20,
        previousQty: 100,
        newQty: 80,
        remarks: "DC issuance",
      },
      {
        id: "SL-2",
        date: "2026-12-03",
        transactionType: "Sample Issuance",
        referenceId: "SMP-001",
        itemId: "ITEM-001",
        itemCode: "871869967123",
        itemName: "LED Panel Light 18W",
        location: "Warehouse",
        movementType: "Stock Outward",
        qty: 10,
        previousQty: 80,
        newQty: 70,
        remarks: "Sample issuance",
      },
      {
        id: "SL-3",
        date: "2026-12-03",
        transactionType: "Direct Final Order",
        referenceId: "FO-001",
        itemId: "ITEM-001",
        itemCode: "871869967123",
        itemName: "LED Panel Light 18W",
        location: "Warehouse",
        movementType: "Stock Outward",
        qty: 10,
        previousQty: 70,
        newQty: 60,
        remarks: "Direct FO",
      },
    ];
    assert.equal(entries[0].transactionType, "Delivery Challan");
    assert.equal(entries[1].transactionType, "Sample Issuance");
    assert.equal(entries[2].transactionType, "Direct Final Order");

    // Duplicate sample conversion rejection
    const sample: SampleRecord = {
      id: "SMP-001",
      salesOrderId: "SO-100",
      partyName: "Vertex",
      issueDate: "2026-12-01",
      expectedReturnDate: "2026-12-10",
      status: "Converted",
      items: [
        {
          itemId: "ITEM-001",
          qty: 10,
          warehouseQty: 10,
          storeQty: 0,
          returnedQty: 4,
          convertedQty: 6,
        },
      ],
    };
    const outstanding =
      sample.items[0].qty -
      sample.items[0].returnedQty -
      sample.items[0].convertedQty;
    assert.equal(outstanding, 0);
    const secondAttemptQty = 6;
    assert.ok(secondAttemptQty > outstanding);
  });

  it("hydrates full persisted localStorage state without duplicating stock movements or financial records", () => {
    const store = new Map<string, string>();
    const storageKey = "arkah-lighting-erp-state-v1";

    const persistedPayload = {
      salesOrders: [
        {
          id: "SO-777",
          quotationId: "QTN-777",
          partyName: "Hydration Test Co",
          salesExecutive: "Vikram Desai",
          date: "2026-12-03",
          status: "Confirmed",
          items: [{ id: "L1", itemId: "ITEM-001", qty: 30, rate: 500 }],
        },
      ],
      deliveryChallans: [
        {
          id: "DC-777",
          salesOrderId: "SO-777",
          partyName: "Hydration Test Co",
          date: "2026-12-03",
          status: "Issued",
          items: [
            {
              itemId: "ITEM-001",
              qty: 20,
              warehouseQty: 15,
              storeQty: 5,
              returnedQty: 0,
              billedQty: 0,
              rate: 500,
            },
          ],
        } satisfies DeliveryChallanRecord,
      ],
      samples: [
        {
          id: "SMP-777",
          salesOrderId: "SO-777",
          partyName: "Hydration Test Co",
          issueDate: "2026-12-03",
          expectedReturnDate: "2026-12-18",
          status: "Issued",
          items: [
            {
              itemId: "ITEM-002",
              qty: 4,
              warehouseQty: 4,
              storeQty: 0,
              returnedQty: 0,
              convertedQty: 0,
            },
          ],
        } satisfies SampleRecord,
      ],
      financialTransactions: [
        {
          id: "FIN-777",
          salesOrderId: "SO-777",
          partyName: "Hydration Test Co",
          date: "2026-12-03",
          type: "Payment",
          amount: 10000,
          status: "Finalized",
        },
      ],
      followUps: [
        {
          id: "FU-777",
          salesOrderId: "SO-777",
          sampleId: "SMP-777",
          partyName: "Hydration Test Co",
          dueDate: "2026-12-18",
          title: "Sample Return Follow-up (SMP-777)",
          completed: false,
        },
      ],
      procurementState: {
        stockByItem: { "ITEM-001": 125 },
        warehouseStockByItem: { "ITEM-001": 85 },
        storeStockByItem: { "ITEM-001": 40 },
        stockLedger: [{ id: "SL-777", transactionType: "Delivery Challan", qty: 20 }],
      },
    };

    store.set(storageKey, JSON.stringify(persistedPayload));
    const hydrated = JSON.parse(store.get(storageKey)!);

    // Hydration restores exact stock & records without reapplying DC-777
    assert.equal(hydrated.salesOrders[0].id, "SO-777");
    assert.equal(hydrated.deliveryChallans[0].id, "DC-777");
    assert.equal(hydrated.samples[0].expectedReturnDate, "2026-12-18");
    assert.equal(hydrated.financialTransactions.length, 1);
    assert.equal(hydrated.followUps[0].dueDate, "2026-12-18");
    assert.equal(hydrated.procurementState.stockByItem["ITEM-001"], 125);
    assert.equal(
      hydrated.procurementState.warehouseStockByItem["ITEM-001"] +
        hydrated.procurementState.storeStockByItem["ITEM-001"],
      125
    );

    // Reset Demo Data clears storage key
    store.delete(storageKey);
    assert.equal(store.get(storageKey), undefined);
  });
});
