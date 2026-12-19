import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  appendPurchaseOrderRemark,
  applyDcIssuance,
  applyDcReturn,
  applyDirectInvoiceDelivery,
  applyGrnInward,
  applySalesOrderChange,
  buildPurchaseQueue,
  calculateSkuShortage,
  cancelGrn,
  cancelPurchaseQueueItems,
  createPurchaseOrderFromQueue,
  deriveSubmittedItemStatus,
  getSubmittedItemAllocatedQty,
  getSubmittedItemPendingQty,
  hasDuplicateSupplierInvoice,
  reconcilePurchaseList,
  saveGrnDraft,
  saveReconciliationDraft,
  submitGrn,
  submitPurchaseListSelection,
  submitReconciliation,
  updateOrCancelPurchaseOrder,
  type ProcurementSalesOrder,
  type ProcurementState,
} from "../procurement-engine";

function makeBaseState(stock = 10): ProcurementState {
  return {
    stockByItem: { "ITEM-001": stock },
    salesOrders: [],
    editableRows: [],
    submittedItems: [],
    purchaseOrders: [],
    allocations: [],
    nextBatchSeq: 1,
    nextPoSeq: 1,
    nextRowSeq: 1,
    nextAllocSeq: 1,
  };
}

function makeSo(
  id: string,
  orderedQty: number,
  status: ProcurementSalesOrder["status"] = "Confirmed",
  deliveredQty = 0
): ProcurementSalesOrder {
  return {
    id,
    customerExecutive: `Customer ${id} · Exec`,
    status,
    items: [
      {
        itemId: "ITEM-001",
        itemCode: "871869967123",
        itemName: "LED Panel Light 18W",
        orderedQty,
        deliveredQty,
      },
    ],
  };
}

describe("Procurement Engine — Purchase List, Purchase Queue & Purchase Order Workflow", () => {
  it("computes consolidated SKU shortage without double-counting available stock", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 20));
    state = applySalesOrderChange(state, makeSo("SO-002", 30));

    const snap = calculateSkuShortage(state, "ITEM-001");
    assert.equal(snap.totalOutstandingSoQty, 50);
    assert.equal(snap.availableStock, 10);
    assert.equal(snap.physicalShortage, 40);
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 40);
    assert.equal(state.editableRows[0].salesOrders?.length, 2);
  });

  it("pushes only incremental uncovered shortages and sends submitted PL items to Purchase Queue without auto-creating POs", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));
    assert.equal(state.editableRows[0].requiredQty, 25);

    const sub1 = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    );
    state = sub1.state;
    assert.equal(sub1.error, undefined);
    assert.equal(sub1.batchId, "PL-001");
    assert.equal(state.editableRows.length, 0);
    assert.equal(state.purchaseOrders.length, 0);
    assert.equal(calculateSkuShortage(state, "ITEM-001").uncoveredShortage, 0);

    const queue1 = buildPurchaseQueue(state);
    assert.equal(queue1.length, 1);
    assert.equal(queue1[0].orderQty, 25);
    assert.equal(queue1[0].allocatedQty, 0);
    assert.equal(queue1[0].pendingQty, 25);

    // SO-002 created for 10 -> total demand 45, stock 10, physical shortage 35, newly pushed 10
    state = applySalesOrderChange(state, makeSo("SO-002", 10));
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // SO-003 created for 15 -> total demand 60, stock 10, physical shortage 50, newly pushed 15 (total uncovered 25)
    state = applySalesOrderChange(state, makeSo("SO-003", 15));
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 25);
  });

  it("handles partial procurement (Order Qty < Required Qty) and over-procurement (Order Qty > Required Qty)", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));

    // Partial: order 15 out of 25
    state = {
      ...state,
      editableRows: state.editableRows.map((r) => ({
        ...r,
        orderQty: "15",
        orderQtyManuallyEdited: true,
      })),
    };
    const res1 = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    );
    state = res1.state;
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Over-procurement: order 20 for remaining 10
    state = {
      ...state,
      editableRows: state.editableRows.map((r) => ({
        ...r,
        orderQty: "20",
        orderQtyManuallyEdited: true,
      })),
    };
    const res2 = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    );
    state = res2.state;
    assert.equal(state.editableRows.length, 0);
    assert.equal(calculateSkuShortage(state, "ITEM-001").activeCommitment, 35);
    // Consolidated in Purchase Queue across PL-001 and PL-002
    const queue = buildPurchaseQueue(state);
    assert.equal(queue.length, 1);
    assert.equal(queue[0].orderQty, 35);
    assert.equal(queue[0].pendingQty, 35);
    assert.equal(queue[0].submittedItems.length, 2);
  });

  it("supports multi-supplier split allocations, Submitted PL statuses (Pending -> Partial -> Allocated), and PO cancellation release", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));
    state = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    ).state;

    const subItem = state.submittedItems[0];
    assert.equal(
      deriveSubmittedItemStatus(subItem, state.purchaseOrders, state.allocations),
      "Pending"
    );
    assert.equal(
      getSubmittedItemAllocatedQty(subItem.id, state.allocations, state.purchaseOrders),
      0
    );
    assert.equal(
      getSubmittedItemPendingQty(subItem, state.allocations, state.purchaseOrders),
      25
    );

    const qRow = buildPurchaseQueue(state)[0];

    // PO-001 for Signify – 15 units (Draft)
    const po1Res = createPurchaseOrderFromQueue(state, {
      supplier: "Signify Innovations (Philips)",
      date: "03 Dec 2026",
      status: "Draft",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          supplierItemCode: "SIG-LED-18W",
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 15,
          rate: 450,
          discountPct: 5,
          taxPct: 18,
        },
      ],
    });
    assert.equal(po1Res.error, undefined);
    state = po1Res.state;
    assert.equal(po1Res.po?.items[0].supplierItemCode, "SIG-LED-18W");
    assert.equal(po1Res.po?.items[0].itemCode, "871869967123");

    // While PO-001 is Draft (not submitted), Submitted PL Item Status remains Pending
    assert.equal(
      deriveSubmittedItemStatus(subItem, state.purchaseOrders, state.allocations),
      "Pending"
    );
    assert.equal(
      getSubmittedItemAllocatedQty(subItem.id, state.allocations, state.purchaseOrders),
      15
    );
    assert.equal(
      getSubmittedItemPendingQty(subItem, state.allocations, state.purchaseOrders),
      10
    );
    assert.equal(buildPurchaseQueue(state)[0].pendingQty, 10);

    // Submitting Draft PO-001 must NOT double-allocate
    const submitPo1 = updateOrCancelPurchaseOrder(state, po1Res.po!.id, {
      status: "Submitted",
    });
    assert.equal(submitPo1.error, undefined);
    state = submitPo1.state;
    assert.equal(
      getSubmittedItemAllocatedQty(subItem.id, state.allocations, state.purchaseOrders),
      15
    );
    assert.equal(
      deriveSubmittedItemStatus(subItem, state.purchaseOrders, state.allocations),
      "Partially Allocated"
    );

    // PO-002 for another distributor – 10 units (Draft so it can be cancelled)
    const po2Res = createPurchaseOrderFromQueue(state, {
      supplier: "Wipro Lighting",
      date: "03 Dec 2026",
      status: "Draft",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 10,
          rate: 440,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    });
    assert.equal(po2Res.error, undefined);
    state = po2Res.state;

    // While PO-002 is Draft (not submitted), status remains Partially Allocated (15 submitted, 10 Draft)
    assert.equal(
      deriveSubmittedItemStatus(subItem, state.purchaseOrders, state.allocations),
      "Partially Allocated"
    );
    assert.equal(buildPurchaseQueue(state).length, 0);

    // Attempting to cancel Submitted PO-001 must be rejected
    const cancelSubmitted = updateOrCancelPurchaseOrder(state, po1Res.po!.id, {
      status: "Cancelled",
    });
    assert.ok(cancelSubmitted.error);
    state = cancelSubmitted.state;
    assert.equal(
      state.purchaseOrders.find((p) => p.id === po1Res.po!.id)?.status,
      "Submitted"
    );

    // Cancel Draft PO-002 -> 10 units return to Purchase Queue without duplicating PL requirements
    const cancelPo2 = updateOrCancelPurchaseOrder(state, po2Res.po!.id, {
      status: "Cancelled",
    });
    assert.equal(cancelPo2.error, undefined);
    state = cancelPo2.state;
    assert.equal(
      getSubmittedItemAllocatedQty(subItem.id, state.allocations, state.purchaseOrders),
      15
    );
    assert.equal(
      deriveSubmittedItemStatus(subItem, state.purchaseOrders, state.allocations),
      "Partially Allocated"
    );
    assert.equal(buildPurchaseQueue(state).length, 1);
    assert.equal(buildPurchaseQueue(state)[0].pendingQty, 10);
    assert.equal(state.editableRows.length, 0);

    // Cancel remaining 10 in Purchase Queue -> status becomes Partial Allocated
    const cancelRem = cancelPurchaseQueueItems(state, [qRow.queueKey]);
    assert.equal(cancelRem.error, undefined);
    assert.equal(cancelRem.cancelledCount, 1);
    state = cancelRem.state;
    assert.equal(buildPurchaseQueue(state).length, 0);
    assert.equal(
      deriveSubmittedItemStatus(
        state.submittedItems[0],
        state.purchaseOrders,
        state.allocations
      ),
      "Under Allocated"
    );
    assert.equal(
      getSubmittedItemPendingQty(
        state.submittedItems[0],
        state.allocations,
        state.purchaseOrders
      ),
      0
    );
    // Uncovered shortage of 10 re-appears in editable Purchase List
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 10);
  });

  it("marks submitted PL item as Cancelled when entire pending queue item is cancelled without creating a PO", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));
    state = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    ).state;

    const qRow = buildPurchaseQueue(state)[0];
    assert.equal(
      deriveSubmittedItemStatus(
        state.submittedItems[0],
        state.purchaseOrders,
        state.allocations
      ),
      "Pending"
    );

    const cancelAll = cancelPurchaseQueueItems(state, [qRow.queueKey]);
    assert.equal(cancelAll.error, undefined);
    state = cancelAll.state;

    assert.equal(buildPurchaseQueue(state).length, 0);
    assert.equal(
      deriveSubmittedItemStatus(
        state.submittedItems[0],
        state.purchaseOrders,
        state.allocations
      ),
      "Cancelled"
    );
    assert.equal(
      getSubmittedItemPendingQty(
        state.submittedItems[0],
        state.allocations,
        state.purchaseOrders
      ),
      0
    );
    // Full 25 uncovered shortage returns to editable Purchase List
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 25);
  });

  it("prevents over-allocation and adjusts allocations when Draft PO qty is reduced", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));
    state = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    ).state;

    const qRow = buildPurchaseQueue(state)[0];

    // Attempt to allocate 30 when pending is 25 -> rejected
    const overRes = createPurchaseOrderFromQueue(state, {
      supplier: "Havells India",
      date: "03 Dec 2026",
      status: "Draft",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 30,
          rate: 500,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    });
    assert.ok(overRes.error);

    // Create Draft PO for 25, then reduce Draft PO qty to 12 -> 13 returns to queue
    const poRes = createPurchaseOrderFromQueue(state, {
      supplier: "Havells India",
      date: "03 Dec 2026",
      status: "Draft",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 25,
          rate: 500,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    });
    state = poRes.state;
    assert.equal(buildPurchaseQueue(state).length, 0);

    const editRes = updateOrCancelPurchaseOrder(state, poRes.po!.id, {
      items: poRes.po!.items.map((it) => ({ ...it, orderQty: 12 })),
    });
    assert.equal(editRes.error, undefined);
    state = editRes.state;
    assert.equal(buildPurchaseQueue(state).length, 1);
    assert.equal(buildPurchaseQueue(state)[0].pendingQty, 13);
  });

  it("does not consolidate Purchase Queue rows with different plants or UOMs", () => {
    let state = makeBaseState(100);
    state = {
      ...state,
      editableRows: [
        {
          id: "PL-001",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          outstandingSoQty: 0,
          availableStock: 100,
          requiredQty: 0,
          orderQty: "10",
          orderQtyManuallyEdited: true,
          supplier: "",
          plant: "INH6",
          createdBy: "Manual",
          customerExecutive: "—",
          sourceType: "Manual",
          createdAt: "03 Dec 2026",
          updatedAt: "03 Dec 2026",
        },
        {
          id: "PL-002",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          outstandingSoQty: 0,
          availableStock: 100,
          requiredQty: 0,
          orderQty: "15",
          orderQtyManuallyEdited: true,
          supplier: "",
          plant: "INSB",
          createdBy: "Manual",
          customerExecutive: "—",
          sourceType: "Manual",
          createdAt: "03 Dec 2026",
          updatedAt: "03 Dec 2026",
        },
      ],
      nextRowSeq: 3,
    };

    state = submitPurchaseListSelection(
      state,
      ["PL-001", "PL-002"],
      "03 Dec 2026"
    ).state;

    const queue = buildPurchaseQueue(state);
    assert.equal(queue.length, 2);
    assert.deepEqual(
      queue.map((q) => q.plant).sort(),
      ["INH6", "INSB"]
    );
  });

  it("handles SO qty increase, reduction, and cancellation", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 30));
    assert.equal(state.editableRows[0].requiredQty, 20);

    state = applySalesOrderChange(state, makeSo("SO-001", 40));
    assert.equal(state.editableRows[0].requiredQty, 30);

    state = applySalesOrderChange(state, makeSo("SO-001", 15));
    assert.equal(state.editableRows[0].requiredQty, 5);

    state = applySalesOrderChange(state, makeSo("SO-001", 15, "Cancelled"));
    assert.equal(state.editableRows.length, 0);
  });

  it("reconciles partial & full independent GRN inwards without changing PO allocation status or double-counting historical commitments", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 35));
    state = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "03 Dec 2026"
    ).state;

    const qRow = buildPurchaseQueue(state)[0];
    state = createPurchaseOrderFromQueue(state, {
      supplier: "Signify Innovations (Philips)",
      date: "03 Dec 2026",
      status: "Submitted",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 25,
          rate: 450,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    }).state;

    // Partial GRN of 15 -> stock 25, remaining commitment 10, uncovered 0
    state = applyGrnInward(state, "ITEM-001", 15);
    assert.equal(state.stockByItem["ITEM-001"], 25);
    assert.equal(calculateSkuShortage(state, "ITEM-001").activeCommitment, 10);
    assert.equal(state.editableRows.length, 0);
    // Submitted PL Item Status reflects PO Allocation ("Fully Allocated"), independent of GRN
    assert.equal(
      deriveSubmittedItemStatus(
        state.submittedItems[0],
        state.purchaseOrders,
        state.allocations
      ),
      "Fully Allocated"
    );

    // Remaining GRN of 10 -> stock 35, commitment 0
    state = applyGrnInward(state, "ITEM-001", 10);
    assert.equal(state.stockByItem["ITEM-001"], 35);
    assert.equal(calculateSkuShortage(state, "ITEM-001").activeCommitment, 0);

    // New SO-002 for 15 -> stock 35, demand 50, shortage 15 (not masked by old PO-001!)
    state = applySalesOrderChange(state, makeSo("SO-002", 15));
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].requiredQty, 15);
  });

  it("handles DC issuance, DC returns, and invoicing against existing DC without double deduction", () => {
    let state = makeBaseState(20);
    state = applySalesOrderChange(state, makeSo("SO-001", 30));
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Issue DC for 15 -> stock 5, outstanding SO 15, physical shortage remains 10 (no false shortage!)
    state = applyDcIssuance(state, "SO-001", "ITEM-001", 15);
    assert.equal(state.stockByItem["ITEM-001"], 5);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // Invoice against existing DC -> must NOT deduct stock or delivery demand again
    state = applyDirectInvoiceDelivery(state, "SO-001", "ITEM-001", 15, true);
    assert.equal(state.stockByItem["ITEM-001"], 5);
    assert.equal(state.editableRows[0].requiredQty, 10);

    // DC return of 5 -> stock 10, outstanding SO 20, physical shortage remains 10
    state = applyDcReturn(state, "SO-001", "ITEM-001", 5);
    assert.equal(state.stockByItem["ITEM-001"], 10);
    assert.equal(state.editableRows[0].requiredQty, 10);
  });

  it("preserves manual rows with zero SO shortage and guarantees idempotency on repeated PL & PO triggers", () => {
    let state = makeBaseState(100);
    state = {
      ...state,
      editableRows: [
        {
          id: "PL-001",
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          outstandingSoQty: 0,
          availableStock: 100,
          requiredQty: 0,
          orderQty: "50",
          orderQtyManuallyEdited: true,
          supplier: "",
          plant: "Trade",
          createdBy: "Manual",
          customerExecutive: "—",
          sourceType: "Manual",
          createdAt: "03 Dec 2026",
          updatedAt: "03 Dec 2026",
        },
      ],
      nextRowSeq: 2,
    };

    state = reconcilePurchaseList(state);
    state = reconcilePurchaseList(state);
    assert.equal(state.editableRows.length, 1);
    assert.equal(state.editableRows[0].orderQty, "50");

    const first = submitPurchaseListSelection(
      state,
      ["PL-001"],
      "03 Dec 2026",
      "PL-IDEM-1"
    );
    const retry = submitPurchaseListSelection(
      first.state,
      ["PL-001"],
      "03 Dec 2026",
      "PL-IDEM-1"
    );
    assert.equal(retry.state.submittedItems.length, 1);
    assert.equal(retry.state.purchaseOrders.length, 0);

    const qRow = buildPurchaseQueue(retry.state)[0];
    const poFirst = createPurchaseOrderFromQueue(retry.state, {
      supplier: "Wipro Lighting",
      date: "03 Dec 2026",
      status: "Draft",
      idempotencyKey: "PO-IDEM-1",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 50,
          rate: 200,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    });
    const poRetry = createPurchaseOrderFromQueue(poFirst.state, {
      supplier: "Wipro Lighting",
      date: "03 Dec 2026",
      status: "Draft",
      idempotencyKey: "PO-IDEM-1",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 50,
          rate: 200,
          discountPct: 0,
          taxPct: 18,
        },
      ],
    });
    assert.equal(poRetry.state.purchaseOrders.length, 1);
    assert.equal(poRetry.state.allocations.length, 1);
  });

  it("retains original PO remarks and appends dated follow-up remarks without overwriting", () => {
    let state = makeBaseState(10);
    state = applySalesOrderChange(state, makeSo("SO-001", 25));
    state = submitPurchaseListSelection(
      state,
      [state.editableRows[0].id],
      "2026-12-03"
    ).state;

    const qRow = buildPurchaseQueue(state)[0];
    const poRes = createPurchaseOrderFromQueue(state, {
      supplier: "Signify Innovations (Philips)",
      date: "2026-12-03",
      notes: "Urgent dispatch required for project site.",
      status: "Submitted",
      lines: [
        {
          queueKey: qRow.queueKey,
          itemId: qRow.itemId,
          itemCode: qRow.itemCode,
          itemName: qRow.itemName,
          uom: qRow.uom,
          plant: qRow.plant,
          poQty: 15,
          rate: 0,
          discountPct: 0,
          taxPct: 0,
        },
      ],
    });
    assert.equal(poRes.error, undefined);
    state = poRes.state;
    const poId = poRes.po!.id;
    assert.equal(state.purchaseOrders[0].remarksHistory?.length, 1);
    assert.equal(
      state.purchaseOrders[0].remarksHistory?.[0].text,
      "Urgent dispatch required for project site."
    );

    const remRes = appendPurchaseOrderRemark(
      state,
      poId,
      "Supplier confirmed dispatch for 2026-12-06.",
      "2026-12-04",
      "Purchase Manager"
    );
    assert.equal(remRes.error, undefined);
    state = remRes.state;
    assert.equal(state.purchaseOrders[0].remarksHistory?.length, 2);
    assert.equal(
      state.purchaseOrders[0].remarksHistory?.[0].text,
      "Urgent dispatch required for project site."
    );
    assert.equal(
      state.purchaseOrders[0].remarksHistory?.[1].text,
      "Supplier confirmed dispatch for 2026-12-06."
    );
    assert.equal(
      state.purchaseOrders[0].remarksHistory?.[1].createdAt,
      "2026-12-04"
    );
  });

  it("handles GRN draft (no stock impact), submit (+Warehouse/+Store once), duplicate invoice check, and cancel reversal", () => {
    let state: ProcurementState = {
      ...makeBaseState(15),
      warehouseStockByItem: { "ITEM-001": 10 },
      storeStockByItem: { "ITEM-001": 5 },
      grns: [],
      nextGrnSeq: 1,
    };

    // Validation: negative qty rejected
    const negRes = submitGrn(state, {
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-100",
      invoiceDate: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: -5,
          storeQty: 10,
        },
      ],
    });
    assert.ok(negRes.error);

    // Save Draft -> no inventory impact
    const draftRes = saveGrnDraft(state, {
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-2401",
      invoiceDate: "2026-12-03",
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
    assert.equal(draftRes.error, undefined);
    state = draftRes.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 10);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 5);
    assert.equal(state.stockByItem["ITEM-001"], 15);

    // Submit Draft -> Warehouse 10+20=30, Store 5+5=10, Total 40
    const subRes = submitGrn(state, {
      id: draftRes.grn!.id,
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-2401",
      invoiceDate: "2026-12-03",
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
    assert.equal(subRes.error, undefined);
    state = subRes.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 30);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 10);
    assert.equal(state.stockByItem["ITEM-001"], 40);

    // Idempotent re-submit -> must NOT double-add stock
    const reSub = submitGrn(state, {
      id: draftRes.grn!.id,
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-2401",
      invoiceDate: "2026-12-03",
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
    assert.equal(reSub.state.stockByItem["ITEM-001"], 40);

    // Duplicate invoice warning helper detects same Supplier + Invoice No.
    assert.equal(
      hasDuplicateSupplierInvoice(
        state.grns ?? [],
        "Signify Innovations (Philips)",
        "INV-2401"
      ),
      true
    );

    // Attempting to cancel Submitted GRN must be rejected and stock preserved
    const cancelRes = cancelGrn(state, draftRes.grn!.id);
    assert.ok(cancelRes.error);
    state = cancelRes.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 30);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 10);
    assert.equal(state.stockByItem["ITEM-001"], 40);
    assert.equal(state.grns?.[0].status, "Submitted");

    // Draft GRN can be cancelled with no stock impact
    const draft2 = saveGrnDraft(state, {
      date: "2026-12-03",
      supplier: "Wipro Lighting",
      invoiceNo: "INV-2402",
      invoiceDate: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          warehouseQty: 5,
          storeQty: 5,
        },
      ],
    });
    state = draft2.state;
    const cancelDraftRes = cancelGrn(state, draft2.grn!.id);
    assert.equal(cancelDraftRes.error, undefined);
    assert.equal(cancelDraftRes.state.grns?.[0].status, "Cancelled");
    assert.equal(cancelDraftRes.state.stockByItem["ITEM-001"], 40);
  });

  it("allows GRN submission with unmatched items retained as Excluded while inwarding only matched items", () => {
    let state: ProcurementState = {
      ...makeBaseState(15),
      warehouseStockByItem: { "ITEM-001": 10 },
      storeStockByItem: { "ITEM-001": 5 },
      grns: [],
      nextGrnSeq: 1,
    };

    // Only unmatched items -> submission rejected
    const onlyUnmatched = submitGrn(state, {
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-900",
      invoiceDate: "2026-12-03",
      items: [
        {
          itemId: "",
          itemCode: "SIG-DRV-40W",
          itemName: "Philips 40W Driver",
          extractedItemCode: "SIG-DRV-40W",
          extractedItemName: "Philips 40W Driver",
          invoiceQty: 12,
          warehouseQty: 0,
          storeQty: 0,
        },
      ],
    });
    assert.ok(onlyUnmatched.error);

    // Mix of matched + unmatched -> matched inwarded, unmatched retained with excluded: true
    const mixed = submitGrn(state, {
      date: "2026-12-03",
      supplier: "Signify Innovations (Philips)",
      invoiceNo: "INV-901",
      invoiceDate: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          invoiceQty: 25,
          warehouseQty: 20,
          storeQty: 5,
        },
        {
          itemId: "",
          itemCode: "SIG-DRV-40W",
          itemName: "Philips 40W Driver",
          extractedItemCode: "SIG-DRV-40W",
          extractedItemName: "Philips 40W Driver",
          invoiceQty: 12,
          warehouseQty: 0,
          storeQty: 0,
        },
      ],
    });
    assert.equal(mixed.error, undefined);
    state = mixed.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 30);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 10);
    assert.equal(state.stockByItem["ITEM-001"], 40);
    assert.equal(mixed.grn?.items.length, 2);
    assert.equal(mixed.grn?.items[0].excluded, false);
    assert.equal(mixed.grn?.items[1].excluded, true);
    assert.equal(mixed.grn?.items[1].warehouseQty, 0);
    assert.equal(mixed.grn?.items[1].storeQty, 0);
  });

  it("handles Stock Reconciliation draft, validations, system drift check, inventory update, and Stock Ledger entries", () => {
    let state: ProcurementState = {
      ...makeBaseState(40),
      warehouseStockByItem: { "ITEM-001": 25, "ITEM-002": 15 },
      storeStockByItem: { "ITEM-001": 15, "ITEM-002": 15 },
      stockByItem: { "ITEM-001": 40, "ITEM-002": 30 },
      reconciliations: [],
      stockLedger: [],
      nextReconSeq: 1,
      nextLedgerSeq: 1,
    };

    // Validation: duplicate item-location rejected
    const dupRes = saveReconciliationDraft(state, {
      date: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 25,
          actualQty: 23,
          remarks: "Mismatch",
        },
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 25,
          actualQty: 24,
          remarks: "Duplicate",
        },
      ],
    });
    assert.ok(dupRes.error);

    // Validation: missing remarks on non-zero adjustment rejected
    const noRemarkRes = submitReconciliation(state, {
      date: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 25,
          actualQty: 23,
          remarks: "",
        },
      ],
    });
    assert.ok(noRemarkRes.error);

    // Validation: non-integer PCS rejected
    const decimalPcsRes = submitReconciliation(state, {
      date: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 25,
          actualQty: 23.5,
          remarks: "Test",
        },
      ],
    });
    assert.ok(decimalPcsRes.error);

    // System qty drift check: expected 20 when actual system is 25 -> prompts review
    const driftRes = submitReconciliation(state, {
      date: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 20,
          actualQty: 23,
          remarks: "Count mismatch",
        },
      ],
    });
    assert.equal(driftRes.systemQtyChanged, true);

    // Save Draft -> no inventory or Stock Ledger impact
    const draftRes = saveReconciliationDraft(state, {
      date: "2026-12-03",
      items: [
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Warehouse",
          expectedSystemQty: 25,
          actualQty: 23,
          remarks: "Physical stock mismatch",
        },
        {
          itemId: "ITEM-002",
          itemCode: "871869967456",
          itemName: "COB Spotlight 12W Warm White",
          uom: "PCS",
          location: "Store",
          expectedSystemQty: 15,
          actualQty: 18,
          remarks: "Excess stock identified",
        },
        {
          itemId: "ITEM-001",
          itemCode: "871869967123",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          location: "Store",
          expectedSystemQty: 15,
          actualQty: 15,
          remarks: "",
        },
      ],
    });
    assert.equal(draftRes.error, undefined);
    state = draftRes.state;
    assert.equal(state.stockLedger?.length, 0);
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 25);

    // Submit -> updates inventory & creates Stock Ledger entries only for non-zero rows
    const subRes = submitReconciliation(state, {
      id: draftRes.reconciliation!.id,
      date: "2026-12-03",
      items: draftRes.reconciliation!.items.map((it) => ({
        itemId: it.itemId,
        itemCode: it.itemCode,
        itemName: it.itemName,
        uom: it.uom,
        location: it.location,
        expectedSystemQty: it.systemQty,
        actualQty: it.actualQty,
        remarks: it.remarks,
      })),
    });
    assert.equal(subRes.error, undefined);
    state = subRes.state;
    assert.equal(state.warehouseStockByItem?.["ITEM-001"], 23);
    assert.equal(state.storeStockByItem?.["ITEM-001"], 15);
    assert.equal(state.stockByItem["ITEM-001"], 38);
    assert.equal(state.storeStockByItem?.["ITEM-002"], 18);
    assert.equal(state.stockByItem["ITEM-002"], 33);
    // Only 2 non-zero adjustments generated ledger entries
    assert.equal(state.stockLedger?.length, 2);
    assert.equal(state.stockLedger?.[0].transactionType, "Stock Reconciliation");
    assert.equal(state.stockLedger?.[0].referenceId, draftRes.reconciliation!.id);
  });
});
