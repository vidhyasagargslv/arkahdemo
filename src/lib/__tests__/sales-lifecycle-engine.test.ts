import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  applyLocationStockAddition,
  applyLocationStockDeduction,
  computeCustomerBalance,
  computeItemQuantityLedger,
  canSalesReturnFinalOrder,
  finalOrdersEligibleForSalesReturn,
  getStandaloneSlipReturns,
  validateUomQuantity,
  type DeliveryChallanRecord,
  type FinancialTransactionRecord,
} from "../sales-lifecycle-engine";

describe("Sales Lifecycle Engine — Inventory, Ledgers & Financial Balances", () => {
  it("rejects negative stock and over-issuance at location level without clamping to zero", () => {
    const wh = { "ITEM-001": 10 };
    const st = { "ITEM-001": 5 };

    const overWh = applyLocationStockDeduction(wh, st, "ITEM-001", 12, 0);
    assert.ok(overWh.error?.includes("Insufficient Warehouse stock"));
    assert.equal(overWh.warehouseStock["ITEM-001"], 10);

    const overSt = applyLocationStockDeduction(wh, st, "ITEM-001", 0, 6);
    assert.ok(overSt.error?.includes("Insufficient Store stock"));
    assert.equal(overSt.storeStock["ITEM-001"], 5);

    const valid = applyLocationStockDeduction(wh, st, "ITEM-001", 4, 3);
    assert.equal(valid.error, undefined);
    assert.equal(valid.warehouseStock["ITEM-001"], 6);
    assert.equal(valid.storeStock["ITEM-001"], 2);
  });

  it("validates UOM-aware quantities (allows decimals for Metres, rejects fractional PCS)", () => {
    assert.equal(validateUomQuantity(2.5, "Metres"), null);
    assert.equal(validateUomQuantity(3, "PCS"), null);
    assert.ok(validateUomQuantity(2.5, "PCS")?.includes("Fractional quantity"));
    assert.ok(validateUomQuantity(0, "PCS")?.includes("greater than zero"));
  });

  it("adds returned stock back to Warehouse and Store accurately", () => {
    const res = applyLocationStockAddition({ "ITEM-001": 6 }, { "ITEM-001": 2 }, "ITEM-001", 3, 1);
    assert.equal(res.error, undefined);
    assert.equal(res.warehouseStock["ITEM-001"], 9);
    assert.equal(res.storeStock["ITEM-001"], 3);
  });

  it("computes item-specific Quantity Ledger independently per Item Master ID", () => {
    const dcs: DeliveryChallanRecord[] = [
      {
        id: "DC-001",
        salesOrderId: "SO-001",
        partyName: "Test",
        date: "2026-12-01",
        status: "Issued",
        items: [
          { itemId: "ITEM-001", qty: 10, warehouseQty: 10, storeQty: 0, returnedQty: 2, billedQty: 5 },
          { itemId: "ITEM-002", qty: 20, warehouseQty: 20, storeQty: 0, returnedQty: 0, billedQty: 0 },
        ],
      },
    ];
    const item1 = computeItemQuantityLedger("ITEM-001", dcs);
    const item2 = computeItemQuantityLedger("ITEM-002", dcs);

    assert.equal(item1.issued, 10);
    assert.equal(item1.returned, 2);
    assert.equal(item1.withCustomer, 8);
    assert.equal(item1.billed, 5);
    assert.equal(item1.pendingBilling, 3);

    assert.equal(item2.issued, 20);
    assert.equal(item2.returned, 0);
    assert.equal(item2.withCustomer, 20);
    assert.equal(item2.billed, 0);
    assert.equal(item2.pendingBilling, 20);
  });

  it("keeps service accessory returns out of the Quantity ledger return rows", () => {
    const dc: DeliveryChallanRecord = {
      id: "DC-ACC",
      salesOrderId: "SO-001",
      partyName: "Test",
      date: "2026-12-01",
      status: "Issued",
      items: [
        { itemId: "ITEM-001", qty: 4, warehouseQty: 4, storeQty: 0, returnedQty: 1, billedQty: 0 },
      ],
      services: [{
        itemId: "SVC-001",
        accessories: [{ itemId: "ACC-001", warehouseQty: 2, storeQty: 0, returnedQty: 2 }],
      }],
      returns: [{
        id: "MR-ACC",
        type: "MR",
        sourceType: "DC",
        sourceId: "DC-ACC",
        partyName: "Test",
        date: "2026-12-02",
        items: [
          { itemId: "ITEM-001", warehouseQty: 1, storeQty: 0 },
          { itemId: "ACC-001", warehouseQty: 2, storeQty: 0 },
        ],
      }],
    };

    const standalone = getStandaloneSlipReturns(dc);
    assert.equal(standalone.length, 1);
    assert.deepEqual(standalone[0].items.map((line) => line.itemId), ["ITEM-001"]);
    assert.equal(standalone[0].items[0].total, 1);
  });

  it("allows a sales return only from a submitted final order", () => {
    assert.equal(canSalesReturnFinalOrder({ status: "Draft" }), false);
    assert.equal(canSalesReturnFinalOrder({ status: "Submitted" }), true);

    const eligible = finalOrdersEligibleForSalesReturn(
      [
        { id: "FO-DRAFT", salesOrderId: "SO-001", status: "Draft" },
        { id: "FO-SUBMITTED", salesOrderId: "SO-001", status: "Submitted" },
        { id: "FO-OTHER", salesOrderId: "SO-002", status: "Submitted" },
      ],
      "SO-001"
    );

    assert.deepEqual(eligible.map((order) => order.id), ["FO-SUBMITTED"]);
  });

  it("computes Customer Balance with advances, partial payments, refunds, credit/debit notes, and pending adjustments", () => {
    const txns: FinancialTransactionRecord[] = [
      { id: "1", salesOrderId: "SO-1", partyName: "A", date: "2026-12-01", type: "Payment", amount: 5000, status: "Finalized" },
      { id: "2", salesOrderId: "SO-1", partyName: "A", date: "2026-12-02", type: "Refund", amount: 500, status: "Finalized" },
      { id: "3", salesOrderId: "SO-1", partyName: "A", date: "2026-12-03", type: "Credit Note", amount: 1000, status: "Finalized" },
      { id: "4", salesOrderId: "SO-1", partyName: "A", date: "2026-12-03", type: "Debit Note", amount: 300, status: "Finalized" },
      { id: "5", salesOrderId: "SO-1", partyName: "A", date: "2026-12-03", type: "Credit Note", amount: 2000, status: "Pending" },
    ];
    // Total Billed 10000 - 5000 + 500 - 1000 + 300 = 4800 (Pending 2000 excluded)
    const res = computeCustomerBalance(10000, txns);
    assert.equal(res.paymentsReceived, 5000);
    assert.equal(res.refunds, 500);
    assert.equal(res.appliedCreditNotes, 1000);
    assert.equal(res.appliedDebitNotes, 300);
    assert.equal(res.pendingAdjustments, 2000);
    assert.equal(res.balance, 4800);
  });
});
