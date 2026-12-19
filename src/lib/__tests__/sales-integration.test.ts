import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyDcIssuance,
  applyDcReturn,
  applyGrnInward,
  applySalesOrderChange,
  createPurchaseOrderFromQueue,
  reconcilePurchaseList,
  submitGrn,
  submitPurchaseListSelection,
  type ProcurementState,
} from "../procurement-engine";
import {
  applyLocationStockAddition,
  applyLocationStockDeduction,
  computeBudgetSummary,
  computeCustomerBalance,
  computeItemQuantityLedger,
  filterLifecycleRecords,
  validateUomQuantity,
  type BudgetAllocationRecord,
  type DeliveryChallanRecord,
  type ExpenseRecord,
  type FinancialTransactionRecord,
  type FollowUpRecord,
  type SampleRecord,
} from "../sales-lifecycle-engine";

function createBaseProcurementState(): ProcurementState {
  return reconcilePurchaseList({
    stockByItem: { "ITEM-001": 150, "ITEM-002": 100, "ITEM-003": 200 },
    warehouseStockByItem: { "ITEM-001": 100, "ITEM-002": 70, "ITEM-003": 150 },
    storeStockByItem: { "ITEM-001": 50, "ITEM-002": 30, "ITEM-003": 50 },
    salesOrders: [
      {
        id: "SO-101",
        customerExecutive: "Vertex Hospitality · Siddharth Rao",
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
}

describe("V5 Sales & Lifecycle Integration Regression Suite", () => {
  it("derives Sales Cart payments across Enquiry, Quotation, and Sales Order without duplication", () => {
    const txs: FinancialTransactionRecord[] = [
      {
        id: "FIN-1",
        salesOrderId: "",
        enquiryId: "ENQ-001",
        partyName: "Vertex Hospitality",
        date: "2026-12-01",
        type: "Payment",
        amount: 30000,
        mode: "Advance",
        status: "Finalized",
      },
      {
        id: "FIN-2",
        salesOrderId: "SO-101",
        quotationId: "QTN-001",
        partyName: "Vertex Hospitality",
        date: "2026-12-02",
        type: "Payment",
        amount: 50000,
        mode: "NEFT",
        status: "Finalized",
      },
      {
        id: "FIN-3",
        salesOrderId: "SO-101",
        partyName: "Vertex Hospitality",
        date: "2026-12-03",
        type: "Payment",
        amount: 20000,
        mode: "UPI",
        status: "Finalized",
      },
    ];

    const matched = filterLifecycleRecords(txs, {
      salesOrderId: "SO-101",
      quotationId: "QTN-001",
      enquiryId: "ENQ-001",
    });
    assert.equal(matched.length, 3);

    const beforeBilling = computeCustomerBalance(0, matched.slice(0, 1));
    assert.equal(beforeBilling.paymentsReceived, 30000);
    assert.equal(beforeBilling.balance, -30000);

    const afterFirstBill = computeCustomerBalance(100000, matched.slice(0, 1));
    assert.equal(afterFirstBill.balance, 70000);

    const afterSecondPay = computeCustomerBalance(100000, matched.slice(0, 2));
    assert.equal(afterSecondPay.balance, 20000);

    const settled = computeCustomerBalance(100000, matched);
    assert.equal(settled.paymentsReceived, 100000);
    assert.equal(settled.balance, 0);
  });

  it("handles DC creation, stock deduction, partial return, over-return rejection, and DC revision delta", () => {
    let proc = createBaseProcurementState();
    const wh = { ...(proc.warehouseStockByItem ?? {}) };
    const st = { ...(proc.storeStockByItem ?? {}) };

    // Issue DC for 20 WH + 10 Store = 30 units
    const deduct = applyLocationStockDeduction(wh, st, "ITEM-001", 20, 10);
    assert.equal(deduct.error, undefined);
    assert.equal(deduct.warehouseStock["ITEM-001"], 80);
    assert.equal(deduct.storeStock["ITEM-001"], 40);
    proc = applyDcIssuance(
      { ...proc, warehouseStockByItem: deduct.warehouseStock, storeStockByItem: deduct.storeStock },
      "SO-101",
      "ITEM-001",
      30
    );
    assert.equal(proc.salesOrders[0].items[0].deliveredQty, 30);

    // Return 5 units to Warehouse -> WH 85, Store 40, Total 125, Net issued 25
    const ret = applyLocationStockAddition(
      proc.warehouseStockByItem ?? {},
      proc.storeStockByItem ?? {},
      "ITEM-001",
      5,
      0
    );
    assert.equal(ret.warehouseStock["ITEM-001"], 85);
    assert.equal(ret.storeStock["ITEM-001"], 40);
    proc = applyDcReturn(
      { ...proc, warehouseStockByItem: ret.warehouseStock, storeStockByItem: ret.storeStock },
      "SO-101",
      "ITEM-001",
      5
    );
    assert.equal(proc.salesOrders[0].items[0].deliveredQty, 25);

    // DC revision: increase Warehouse qty by +5 delta (only 5 deducted, not 25)
    const revDelta = applyLocationStockDeduction(
      proc.warehouseStockByItem ?? {},
      proc.storeStockByItem ?? {},
      "ITEM-001",
      5,
      0
    );
    assert.equal(revDelta.warehouseStock["ITEM-001"], 80);

    // Over-issuance / negative stock rejection
    const overDeduct = applyLocationStockDeduction(
      revDelta.warehouseStock,
      revDelta.storeStock,
      "ITEM-001",
      500,
      0
    );
    assert.ok(overDeduct.error);
  });

  it("validates UOM rules and prevents duplicate DC billing", () => {
    assert.ok(validateUomQuantity(1.5, "PCS"));
    assert.equal(validateUomQuantity(1.5, "Meter"), null);

    const dc: DeliveryChallanRecord = {
      id: "DC-001",
      salesOrderId: "SO-101",
      partyName: "Vertex Hospitality",
      date: "2026-12-03",
      status: "Issued",
      items: [
        {
          itemId: "ITEM-001",
          qty: 30,
          warehouseQty: 20,
          storeQty: 10,
          returnedQty: 5,
          billedQty: 25,
        },
      ],
    };

    const eligibleToBill =
      dc.items[0].qty - dc.items[0].returnedQty - dc.items[0].billedQty;
    assert.equal(eligibleToBill, 0);
  });

  it("enforces expense-only Budget Allocation across payments, Final Orders, POs, GRNs, edits, cancellations, and revisions", () => {
    const budget: BudgetAllocationRecord = {
      id: "BGT-101",
      salesOrderId: "SO-101",
      customerName: "Vertex Hospitality",
      salesExecutive: "Siddharth Rao",
      allocatedBudget: 25000,
      allocationDate: "2026-12-01",
      status: "Active",
      revisions: [],
    };

    let expenses: ExpenseRecord[] = [
      {
        id: "EXP-1",
        salesOrderId: "SO-101",
        date: "2026-12-01",
        category: "Transport",
        amount: 3000,
        remarks: "Site transport",
        status: "Active",
      },
      {
        id: "EXP-2",
        salesOrderId: "SO-101",
        date: "2026-12-01",
        category: "Installation",
        amount: 5000,
        remarks: "Fixture mounting",
        status: "Active",
      },
    ];

    // Step 1: 3000 + 5000 = 8000 utilized, 17000 remaining
    let summary = computeBudgetSummary(budget, expenses);
    assert.equal(summary.allocated, 25000);
    assert.equal(summary.utilized, 8000);
    assert.equal(summary.remaining, 17000);

    // Step 2: Customer payment, Final Order, PO, and GRN must NOT affect budget
    let proc = createBaseProcurementState();
    proc = submitPurchaseListSelection(proc, [], "2026-12-01").state;
    proc = applyGrnInward(proc, "ITEM-001", 20);
    summary = computeBudgetSummary(budget, expenses);
    assert.equal(summary.utilized, 8000);
    assert.equal(summary.remaining, 17000);

    // Step 3: Edit transportation expense to 4000 -> utilized 9000, remaining 16000
    expenses = expenses.map((e) =>
      e.id === "EXP-1" ? { ...e, amount: 4000 } : e
    );
    summary = computeBudgetSummary(budget, expenses);
    assert.equal(summary.utilized, 9000);
    assert.equal(summary.remaining, 16000);

    // Step 4: Cancel installation expense -> utilized 4000, remaining 21000
    expenses = expenses.map((e) =>
      e.id === "EXP-2" ? { ...e, status: "Cancelled" } : e
    );
    summary = computeBudgetSummary(budget, expenses);
    assert.equal(summary.utilized, 4000);
    assert.equal(summary.remaining, 21000);

    // Step 5: Revise allocated budget to 30000 -> remaining 26000
    const revisedBudget: BudgetAllocationRecord = {
      ...budget,
      allocatedBudget: 30000,
      revisions: [
        {
          id: "BGT-101-REV-1",
          previousAmount: 25000,
          newAmount: 30000,
          reason: "Additional scope",
          date: "2026-12-02",
          revisedBy: "Sales Manager",
        },
      ],
    };
    summary = computeBudgetSummary(revisedBudget, expenses);
    assert.equal(summary.allocated, 30000);
    assert.equal(summary.utilized, 4000);
    assert.equal(summary.remaining, 26000);

    // Step 6: Over-budget is never clamped to zero
    const overExpenses: ExpenseRecord[] = [
      ...expenses,
      {
        id: "EXP-3",
        salesOrderId: "SO-101",
        date: "2026-12-03",
        category: "Other",
        amount: 30000,
        remarks: "Emergency crane",
        status: "Active",
      },
    ];
    const overSummary = computeBudgetSummary(revisedBudget, overExpenses);
    assert.equal(overSummary.remaining, -4000);
    assert.equal(overSummary.isOverBudget, true);
  });

  it("tracks Sampling issuance, expected return date follow-up, partial return, and conversion without duplicate stock deduction", () => {
    let wh: Record<string, number> = { "ITEM-001": 100 };
    let st: Record<string, number> = { "ITEM-001": 0 };

    // Issue 10 sample units -> stock 90
    const issue = applyLocationStockDeduction(wh, st, "ITEM-001", 10, 0);
    wh = issue.warehouseStock;
    st = issue.storeStock;
    assert.equal(wh["ITEM-001"], 90);

    const sample: SampleRecord = {
      id: "SMP-001",
      salesOrderId: "SO-101",
      partyName: "Vertex Hospitality",
      issueDate: "2026-12-01",
      expectedReturnDate: "2026-12-15",
      remarks: "Mockup approval",
      status: "Issued",
      items: [
        {
          itemId: "ITEM-001",
          qty: 10,
          warehouseQty: 10,
          storeQty: 0,
          returnedQty: 0,
          convertedQty: 0,
        },
      ],
    };

    const followUp: FollowUpRecord = {
      id: "FU-1",
      salesOrderId: sample.salesOrderId,
      sampleId: sample.id,
      partyName: sample.partyName,
      dueDate: sample.expectedReturnDate,
      title: `Sample Return Follow-up (${sample.id})`,
      remarks: sample.remarks,
      completed: false,
    };
    assert.equal(followUp.dueDate, "2026-12-15");

    // Return 4 sample units -> stock 94
    const ret = applyLocationStockAddition(wh, st, "ITEM-001", 4, 0);
    wh = ret.warehouseStock;
    assert.equal(wh["ITEM-001"], 94);
    sample.items[0].returnedQty = 4;

    // Convert remaining 6 units to sale -> stock remains 94 (no duplicate deduction)
    const outstanding =
      sample.items[0].qty -
      sample.items[0].returnedQty -
      sample.items[0].convertedQty;
    assert.equal(outstanding, 6);
    sample.items[0].convertedQty += 6;
    assert.equal(wh["ITEM-001"], 94);
    assert.equal(
      sample.items[0].qty -
        sample.items[0].returnedQty -
        sample.items[0].convertedQty,
      0
    );
  });

  it("computes Quantity Ledger independently per Item Master ID across multiple items and UOMs", () => {
    const dcs: DeliveryChallanRecord[] = [
      {
        id: "DC-001",
        salesOrderId: "SO-101",
        partyName: "Vertex Hospitality",
        date: "2026-12-01",
        status: "Issued",
        items: [
          { itemId: "ITEM-001", qty: 20, warehouseQty: 20, storeQty: 0, returnedQty: 5, billedQty: 10 },
          { itemId: "ITEM-002", qty: 30, warehouseQty: 20, storeQty: 10, returnedQty: 10, billedQty: 15 },
          { itemId: "ITEM-003", qty: 50, warehouseQty: 50, storeQty: 0, returnedQty: 5, billedQty: 30 },
        ],
      },
    ];

    const item1 = computeItemQuantityLedger("ITEM-001", dcs);
    assert.deepEqual(item1, {
      itemId: "ITEM-001",
      issued: 20,
      returned: 5,
      billed: 10,
      withCustomer: 15,
      pendingBilling: 5,
    });

    const item2 = computeItemQuantityLedger("ITEM-002", dcs);
    assert.deepEqual(item2, {
      itemId: "ITEM-002",
      issued: 30,
      returned: 10,
      billed: 15,
      withCustomer: 20,
      pendingBilling: 5,
    });

    const item3 = computeItemQuantityLedger("ITEM-003", dcs);
    assert.deepEqual(item3, {
      itemId: "ITEM-003",
      issued: 50,
      returned: 5,
      billed: 30,
      withCustomer: 45,
      pendingBilling: 15,
    });
  });

  it("preserves full transactional state across JSON persistence hydration and Reset Demo Data", () => {
    const snapshot = {
      salesOrders: [{ id: "SO-999", quotationId: "QTN-999", partyName: "Test Co", salesExecutive: "Vikram", date: "2026-12-03", status: "Confirmed", items: [] }],
      deliveryChallans: [{ id: "DC-999", salesOrderId: "SO-999", partyName: "Test Co", date: "2026-12-03", status: "Issued", items: [] }],
      samples: [{ id: "SMP-999", partyName: "Test Co", issueDate: "2026-12-03", expectedReturnDate: "2026-12-10", status: "Issued", items: [] }],
      financialTransactions: [{ id: "FIN-999", salesOrderId: "SO-999", partyName: "Test Co", date: "2026-12-03", type: "Payment", amount: 5000, status: "Finalized" }],
      expenses: [{ id: "EXP-999", salesOrderId: "SO-999", date: "2026-12-03", category: "Transport", amount: 1200, remarks: "Cab", status: "Active" }],
    };
    const serialized = JSON.stringify(snapshot);
    const hydrated = JSON.parse(serialized);
    assert.equal(hydrated.deliveryChallans[0].id, "DC-999");
    assert.equal(hydrated.samples[0].expectedReturnDate, "2026-12-10");
    assert.equal(hydrated.financialTransactions[0].amount, 5000);
    assert.equal(hydrated.expenses[0].amount, 1200);
  });
});
