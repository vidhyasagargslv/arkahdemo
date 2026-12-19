import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildEmptyPersistedState,
  buildSeedPersistedState,
  CRM_STORAGE_KEY,
  getFulfilledQtyByItem,
  parsePersistedState,
  serializePersistedState,
  type PersistedCrmState,
} from "../crm-persistence";
import {
  applyDcIssuance,
  type ProcurementState,
} from "../procurement-engine";
import {
  getFinalOrderTotals,
  getServiceAccessoryError,
  prepareRegularSlipDraftLines,
  updateRegularSlipSplit,
  validateAndApplySampleConversion,
  validateAndPrepareFinalOrder,
  type DeliveryChallanRecord,
  type FinalOrderLineItem,
  type FinalOrderRecord,
  type SalesOrderRecord,
  type SampleRecord,
} from "../sales-lifecycle-engine";

function cloneState(state: PersistedCrmState): PersistedCrmState {
  return parsePersistedState(serializePersistedState(state))!;
}

function assertUnchanged(before: PersistedCrmState, after: PersistedCrmState) {
  assert.equal(
    serializePersistedState(before),
    serializePersistedState(after),
    "Rejected operation must leave persisted business state unchanged"
  );
}

function snapshotProcurement(proc: ProcurementState) {
  return {
    stock: { ...proc.stockByItem },
    wh: { ...(proc.warehouseStockByItem ?? {}) },
    st: { ...(proc.storeStockByItem ?? {}) },
    ledgerLen: (proc.stockLedger ?? []).length,
    delivered: proc.salesOrders.map((s) => ({
      id: s.id,
      items: s.items.map((i) => ({
        itemId: i.itemId,
        deliveredQty: i.deliveredQty,
      })),
    })),
  };
}

function applySampleConversion(
  state: PersistedCrmState,
  input: {
    sampleId: string;
    salesOrderId: string;
    items: { itemId: string; qty: number }[];
  }
): { state: PersistedCrmState; error?: string } {
  const itemUoms = Object.fromEntries(state.items.map((i) => [i.id, i.uom]));
  const result = validateAndApplySampleConversion({
    samples: state.samples,
    salesOrders: state.salesOrders,
    fulfilledBySoItem: getFulfilledQtyByItem(
      state.procurementState,
      input.salesOrderId
    ),
    itemUoms,
    input,
  });
  if (result.error) return { state, error: result.error };

  let nextProc = state.procurementState;
  const stockBefore = snapshotProcurement(nextProc);
  for (const conv of input.items) {
    nextProc = applyDcIssuance(
      nextProc,
      input.salesOrderId,
      conv.itemId,
      conv.qty,
      undefined,
      true
    );
  }
  // Conversion must not change physical stock
  assert.deepEqual(
    {
      stock: nextProc.stockByItem,
      wh: nextProc.warehouseStockByItem,
      st: nextProc.storeStockByItem,
      ledgerLen: (nextProc.stockLedger ?? []).length,
    },
    {
      stock: stockBefore.stock,
      wh: stockBefore.wh,
      st: stockBefore.st,
      ledgerLen: stockBefore.ledgerLen,
    }
  );

  return {
    state: {
      ...state,
      samples: result.samples,
      procurementState: nextProc,
    },
  };
}

function applyFinalOrder(
  state: PersistedCrmState,
  input: {
    salesOrderId: string;
    quotationId?: string;
    partyName: string;
    salesExecutive: string;
    dcIds?: string[];
    items?: FinalOrderLineItem[];
    date?: string;
    status?: "Draft" | "Submitted";
  }
): { state: PersistedCrmState; finalOrder: FinalOrderRecord | null; error?: string } {
  const itemUoms = Object.fromEntries(state.items.map((i) => [i.id, i.uom]));
  const itemMeta = Object.fromEntries(
    state.items.map((i) => [
      i.id,
      { itemCode: i.itemCode, itemName: i.itemName },
    ])
  );
  const result = validateAndPrepareFinalOrder({
    salesOrders: state.salesOrders,
    deliveryChallans: state.deliveryChallans,
    finalOrders: state.finalOrders,
    warehouseStock: state.procurementState.warehouseStockByItem ?? {},
    storeStock: state.procurementState.storeStockByItem ?? {},
    fulfilledBySoItem: getFulfilledQtyByItem(
      state.procurementState,
      input.salesOrderId
    ),
    itemUoms,
    itemMeta,
    input,
  });
  if (result.error || !result.finalOrder) {
    return { state, finalOrder: null, error: result.error };
  }

  let nextProc = state.procurementState;
  let nextDcs = state.deliveryChallans;
  if (result.isDirect) {
    nextProc = {
      ...nextProc,
      warehouseStockByItem: result.warehouseStock,
      storeStockByItem: result.storeStock,
      stockByItem: Object.keys({
        ...result.warehouseStock,
        ...result.storeStock,
      }).reduce<Record<string, number>>((acc, k) => {
        acc[k] =
          (result.warehouseStock[k] ?? 0) + (result.storeStock[k] ?? 0);
        return acc;
      }, {}),
    };
    for (const req of result.billedItems) {
      nextProc = applyDcIssuance(
        nextProc,
        input.salesOrderId,
        req.itemId,
        req.qty,
        undefined,
        true
      );
    }
  } else {
    nextDcs = result.deliveryChallans;
  }

  return {
    state: {
      ...state,
      deliveryChallans: nextDcs,
      procurementState: nextProc,
      finalOrders: [result.finalOrder, ...state.finalOrders],
    },
    finalOrder: result.finalOrder,
  };
}

function makeSample(overrides?: Partial<SampleRecord>): SampleRecord {
  return {
    id: "SMP-900",
    salesOrderId: "SO-002",
    partyName: "Vertex Hospitality Group",
    issueDate: "2026-12-03",
    expectedReturnDate: "2026-12-20",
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
    ...overrides,
  };
}

function makeDc(overrides?: Partial<DeliveryChallanRecord>): DeliveryChallanRecord {
  return {
    id: "DC-900",
    salesOrderId: "SO-002",
    partyName: "Vertex Hospitality Group",
    date: "2026-12-03",
    status: "Issued",
    items: [
      {
        itemId: "ITEM-001",
        qty: 20,
        warehouseQty: 20,
        storeQty: 0,
        returnedQty: 0,
        billedQty: 0,
        rate: 480,
      },
    ],
    ...overrides,
  };
}

describe("V7 — Sample Conversion Validation (store/engine path)", () => {
  it("Scenario A — valid partial conversion without additional stock deduction", () => {
    // Opening 100 → issue 10 → return 4 → available 94; convert 3 with no further deduction
    let state = buildSeedPersistedState();
    state = {
      ...state,
      procurementState: {
        ...state.procurementState,
        warehouseStockByItem: {
          ...state.procurementState.warehouseStockByItem,
          "ITEM-001": 94,
        },
        storeStockByItem: {
          ...state.procurementState.storeStockByItem,
          "ITEM-001": 0,
        },
        stockByItem: {
          ...state.procurementState.stockByItem,
          "ITEM-001": 94,
        },
      },
      samples: [
        makeSample({
          items: [
            {
              itemId: "ITEM-001",
              qty: 10,
              warehouseQty: 10,
              storeQty: 0,
              returnedQty: 4,
              convertedQty: 0,
            },
          ],
          status: "Partially Returned",
        }),
      ],
    };

    const stockBefore = state.procurementState.stockByItem["ITEM-001"];
    const converted = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 3 }],
    });
    assert.equal(converted.error, undefined);
    state = converted.state;

    const sample = state.samples.find((s) => s.id === "SMP-900")!;
    assert.equal(sample.items[0].convertedQty, 3);
    assert.equal(
      sample.items[0].qty -
        sample.items[0].returnedQty -
        sample.items[0].convertedQty,
      3
    );
    assert.equal(state.procurementState.stockByItem["ITEM-001"], stockBefore);
    assert.equal(state.procurementState.stockByItem["ITEM-001"], 94);
    const delivered = getFulfilledQtyByItem(state.procurementState, "SO-002")[
      "ITEM-001"
    ];
    assert.equal(delivered, 3);
  });

  it("Scenario B — excess conversion rejected without state mutation", () => {
    const state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      samples: [
        makeSample({
          items: [
            {
              itemId: "ITEM-001",
              qty: 10,
              warehouseQty: 10,
              storeQty: 0,
              returnedQty: 4,
              convertedQty: 3,
            },
          ],
        }),
      ],
    };
    const before = cloneState(state);
    const result = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 4 }],
    });
    assert.ok(result.error);
    assert.match(result.error!, /only 3 sample units are eligible/i);
    assertUnchanged(before, result.state);
  });

  it("Scenario C — customer mismatch rejected", () => {
    const state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      samples: [
        makeSample({
          partyName: "Customer A",
          salesOrderId: undefined,
        }),
      ],
    };
    const before = cloneState(state);
    const result = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002", // Vertex Hospitality Group
      items: [{ itemId: "ITEM-001", qty: 1 }],
    });
    assert.ok(result.error);
    assert.match(result.error!, /belongs to Customer A/i);
    assertUnchanged(before, result.state);
  });

  it("Scenario D — duplicate conversion rejected", () => {
    let state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      samples: [
        makeSample({
          items: [
            {
              itemId: "ITEM-001",
              qty: 10,
              warehouseQty: 10,
              storeQty: 0,
              returnedQty: 4,
              convertedQty: 3,
            },
          ],
        }),
      ],
    };
    const first = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 3 }],
    });
    assert.equal(first.error, undefined);
    state = first.state;
    const before = cloneState(state);
    const second = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 1 }],
    });
    assert.ok(second.error);
    assertUnchanged(before, second.state);
  });

  it("Scenario E — excess Sales Order fulfilment rejected", () => {
    const so: SalesOrderRecord = {
      id: "SO-880",
      quotationId: "",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      date: "2026-12-03",
      status: "Confirmed",
      items: [{ id: "l1", itemId: "ITEM-001", qty: 4, rate: 480 }],
    };
    const state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      salesOrders: [...buildSeedPersistedState().salesOrders, so],
      procurementState: {
        ...buildSeedPersistedState().procurementState,
        salesOrders: [
          ...buildSeedPersistedState().procurementState.salesOrders,
          {
            id: "SO-880",
            customerExecutive: "Vertex Hospitality Group · Siddharth Rao",
            status: "Confirmed",
            items: [
              {
                itemId: "ITEM-001",
                itemCode: "871869967123",
                itemName: "LED Panel Light 18W",
                orderedQty: 4,
                deliveredQty: 0,
              },
            ],
          },
        ],
      },
      samples: [
        makeSample({
          salesOrderId: "SO-880",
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
        }),
      ],
    };
    const before = cloneState(state);
    const result = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-880",
      items: [{ itemId: "ITEM-001", qty: 6 }],
    });
    assert.ok(result.error);
    assert.match(result.error!, /only has 4 units pending fulfilment/i);
    assertUnchanged(before, result.state);
  });

  it("Scenario F — standalone sample associates to matching Sales Order without stock deduction", () => {
    let state = buildSeedPersistedState();
    const stockBefore = state.procurementState.stockByItem["ITEM-001"];
    state = {
      ...state,
      samples: [
        makeSample({
          salesOrderId: undefined,
          partyName: "Vertex Hospitality Group",
        }),
      ],
    };
    const result = applySampleConversion(state, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 5 }],
    });
    assert.equal(result.error, undefined);
    const sample = result.state.samples.find((s) => s.id === "SMP-900")!;
    assert.equal(sample.salesOrderId, "SO-002");
    assert.equal(sample.items[0].convertedQty, 5);
    assert.equal(
      result.state.procurementState.stockByItem["ITEM-001"],
      stockBefore
    );
  });

  it("rejects zero, negative, fractional PCS, cancelled SO, and invalid associations", () => {
    const base: PersistedCrmState = {
      ...buildSeedPersistedState(),
      samples: [makeSample()],
    };

    for (const qty of [0, -2, 1.5]) {
      const before = cloneState(base);
      const result = applySampleConversion(base, {
        sampleId: "SMP-900",
        salesOrderId: "SO-002",
        items: [{ itemId: "ITEM-001", qty }],
      });
      assert.ok(result.error, `expected rejection for qty=${qty}`);
      assertUnchanged(before, result.state);
    }

    const missingSample = applySampleConversion(base, {
      sampleId: "SMP-MISSING",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 1 }],
    });
    assert.match(missingSample.error!, /not found/i);

    const wrongItem = applySampleConversion(base, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-999", qty: 1 }],
    });
    assert.match(wrongItem.error!, /not found on SMP-900/i);

    const linkedElsewhere: PersistedCrmState = {
      ...base,
      samples: [makeSample({ salesOrderId: "SO-006" })],
    };
    const wrongSo = applySampleConversion(linkedElsewhere, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 1 }],
    });
    assert.match(wrongSo.error!, /already linked to SO-006/i);

    const cancelled: PersistedCrmState = {
      ...base,
      salesOrders: base.salesOrders.map((s) =>
        s.id === "SO-002" ? { ...s, status: "Cancelled" as const } : s
      ),
    };
    const cancelledRes = applySampleConversion(cancelled, {
      sampleId: "SMP-900",
      salesOrderId: "SO-002",
      items: [{ itemId: "ITEM-001", qty: 1 }],
    });
    assert.match(cancelledRes.error!, /Cancelled/i);
  });
});

describe("V7 — Final Order / DC Association Validation", () => {
  it("accepts valid DC belonging to current Sales Order", () => {
    const state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [makeDc()],
    };
    const result = applyFinalOrder(state, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-900"],
    });
    assert.equal(result.error, undefined);
    assert.ok(result.finalOrder);
    assert.equal(result.finalOrder!.items?.[0].qty, 20);
    const dc = result.state.deliveryChallans.find((d) => d.id === "DC-900")!;
    assert.equal(dc.items[0].billedQty, 20);
    assert.equal(dc.status, "Billed");
  });

  it("rejects DC belonging to another Sales Order / customer / nonexistent / cancelled", () => {
    const base: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [
        makeDc({ id: "DC-A", salesOrderId: "SO-006", partyName: "Apex Commercial Towers" }),
        makeDc({
          id: "DC-B",
          salesOrderId: "SO-002",
          partyName: "Other Customer",
        }),
        makeDc({ id: "DC-C", status: "Cancelled" }),
      ],
    };

    const otherSo = applyFinalOrder(base, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-A"],
    });
    assert.match(otherSo.error!, /belongs to SO-006/i);
    assertUnchanged(base, otherSo.state);

    const otherCustomer = applyFinalOrder(base, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-B"],
    });
    assert.match(otherCustomer.error!, /belongs to Other Customer/i);
    assertUnchanged(base, otherCustomer.state);

    const missing = applyFinalOrder(base, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-MISSING"],
    });
    assert.match(missing.error!, /not found/i);
    assertUnchanged(base, missing.state);

    const cancelled = applyFinalOrder(base, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-C"],
    });
    assert.match(cancelled.error!, /cancelled/i);
    assertUnchanged(base, cancelled.state);
  });

  it("rejects previously billed, returned, and excess billing; accepts consolidated multi-DC", () => {
    const billedState: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [
        makeDc({
          items: [
            {
              itemId: "ITEM-001",
              qty: 20,
              warehouseQty: 20,
              storeQty: 0,
              returnedQty: 0,
              billedQty: 20,
              rate: 480,
            },
          ],
        }),
      ],
    };
    const billed = applyFinalOrder(billedState, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-900"],
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 5,
          rate: 480,
        },
      ],
    });
    assert.ok(billed.error);
    assertUnchanged(billedState, billed.state);

    const returnedState: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [
        makeDc({
          items: [
            {
              itemId: "ITEM-001",
              qty: 20,
              warehouseQty: 20,
              storeQty: 0,
              returnedQty: 20,
              billedQty: 0,
              rate: 480,
            },
          ],
        }),
      ],
    };
    const returned = applyFinalOrder(returnedState, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-900"],
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 1,
          rate: 480,
        },
      ],
    });
    assert.ok(returned.error);
    assertUnchanged(returnedState, returned.state);

    const excessState: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [makeDc()],
    };
    const excess = applyFinalOrder(excessState, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-900"],
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 25,
          rate: 480,
        },
      ],
    });
    assert.match(excess.error!, /insufficient unbilled DC quantity/i);
    assertUnchanged(excessState, excess.state);

    const multi: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [
        makeDc({
          id: "DC-901",
          items: [
            {
              itemId: "ITEM-001",
              qty: 10,
              warehouseQty: 10,
              storeQty: 0,
              returnedQty: 0,
              billedQty: 0,
              rate: 480,
            },
          ],
        }),
        makeDc({
          id: "DC-902",
          items: [
            {
              itemId: "ITEM-001",
              qty: 8,
              warehouseQty: 8,
              storeQty: 0,
              returnedQty: 0,
              billedQty: 0,
              rate: 480,
            },
          ],
        }),
      ],
    };
    const consolidated = applyFinalOrder(multi, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-901", "DC-902"],
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 18,
          rate: 480,
        },
      ],
    });
    assert.equal(consolidated.error, undefined);
    assert.equal(consolidated.finalOrder!.items?.[0].qty, 18);

    // Duplicate DC ids must not double-bill
    const dup = applyFinalOrder(multi, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-901", "DC-901"],
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 10,
          rate: 480,
        },
      ],
    });
    assert.equal(dup.error, undefined);
    assert.equal(dup.finalOrder!.items?.[0].qty, 10);
  });

  it("rejects direct Final Order over stock and over pending fulfilment", () => {
    const state = buildSeedPersistedState();
    // Within SO pending fulfilment (100) but exceeds Warehouse stock (100)
    const overStock = applyFinalOrder(state, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 50,
          rate: 480,
          warehouseQty: 200,
          storeQty: 0,
        },
      ],
    });
    assert.ok(overStock.error);
    assert.match(overStock.error!, /Insufficient Warehouse stock/i);
    assertUnchanged(state, overStock.state);

    const overFulfil = applyFinalOrder(state, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      items: [
        {
          itemId: "ITEM-001",
          itemName: "LED Panel Light 18W",
          uom: "PCS",
          qty: 101,
          rate: 480,
          warehouseQty: 50,
          storeQty: 45,
        },
      ],
    });
    assert.ok(overFulfil.error);
    assert.match(overFulfil.error!, /pending fulfilment/i);
    assertUnchanged(state, overFulfil.state);
  });
});

describe("V7 — Actual Persistence / Hydration / Reset (provider helpers)", () => {
  it("hydrates provider persistence payload without reapplying stock movements or duplicating records", () => {
    const seed = buildSeedPersistedState();
    assert.equal(CRM_STORAGE_KEY, "arkah-lighting-erp-state-v1");
    assert.equal(seed.procurementState.stockByItem["ITEM-001"], 145);
    assert.equal(
      (seed.procurementState.warehouseStockByItem?.["ITEM-001"] ?? 0) +
        (seed.procurementState.storeStockByItem?.["ITEM-001"] ?? 0),
      145
    );

    // Simulate transactional work then persist via the same helpers the provider uses
    let live: PersistedCrmState = {
      ...seed,
      salesOrders: [
        ...seed.salesOrders,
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
        makeDc({
          id: "DC-777",
          salesOrderId: "SO-777",
          partyName: "Hydration Test Co",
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
        }),
      ],
      samples: [
        makeSample({
          id: "SMP-777",
          salesOrderId: "SO-777",
          partyName: "Hydration Test Co",
          expectedReturnDate: "2026-12-18",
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
        }),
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
      expenses: [
        ...seed.expenses,
        {
          id: "EXP-777",
          salesOrderId: "SO-777",
          date: "2026-12-03",
          category: "Travel",
          amount: 1200,
          remarks: "Site visit",
          status: "Active",
        },
      ],
      budgetAllocations: [
        ...seed.budgetAllocations,
        {
          id: "BGT-777",
          salesOrderId: "SO-777",
          customerName: "Hydration Test Co",
          salesExecutive: "Vikram Desai",
          allocatedBudget: 5000,
          allocationDate: "2026-12-03",
          status: "Active",
          revisions: [],
        },
      ],
      procurementState: {
        ...seed.procurementState,
        stockByItem: { ...seed.procurementState.stockByItem, "ITEM-001": 125 },
        warehouseStockByItem: {
          ...seed.procurementState.warehouseStockByItem,
          "ITEM-001": 85,
        },
        storeStockByItem: {
          ...seed.procurementState.storeStockByItem,
          "ITEM-001": 40,
        },
        stockLedger: [
          {
            id: "SL-777",
            date: "2026-12-03",
            transactionType: "Delivery Challan",
            referenceId: "DC-777",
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
          ...(seed.procurementState.stockLedger ?? []),
        ],
      },
    };

    const raw = serializePersistedState(live);
    // Fresh provider mount: parse only — do not re-run stock movements
    const hydrated = parsePersistedState(raw);
    assert.ok(hydrated);
    assert.equal(hydrated!.salesOrders.find((s) => s.id === "SO-777")?.id, "SO-777");
    assert.equal(hydrated!.deliveryChallans[0].id, "DC-777");
    assert.equal(hydrated!.samples[0].expectedReturnDate, "2026-12-18");
    assert.equal(hydrated!.financialTransactions.length, 1);
    assert.equal(hydrated!.followUps.length, 1);
    assert.equal(hydrated!.expenses.find((e) => e.id === "EXP-777")?.amount, 1200);
    assert.equal(
      hydrated!.budgetAllocations.find((b) => b.id === "BGT-777")?.allocatedBudget,
      5000
    );
    assert.equal(hydrated!.procurementState.stockByItem["ITEM-001"], 125);
    assert.equal(
      (hydrated!.procurementState.warehouseStockByItem?.["ITEM-001"] ?? 0) +
        (hydrated!.procurementState.storeStockByItem?.["ITEM-001"] ?? 0),
      125
    );
    assert.equal(
      (hydrated!.procurementState.stockLedger ?? []).filter(
        (e) => e.referenceId === "DC-777"
      ).length,
      1
    );

    // Second hydrate of the same payload must not invent duplicates
    const rehydrated = parsePersistedState(serializePersistedState(hydrated!))!;
    assert.equal(rehydrated.financialTransactions.length, 1);
    assert.equal(rehydrated.followUps.length, 1);
    assert.equal(rehydrated.expenses.filter((e) => e.id === "EXP-777").length, 1);
    assert.equal(
      (rehydrated.procurementState.stockLedger ?? []).filter(
        (e) => e.referenceId === "DC-777"
      ).length,
      1
    );

    // New document IDs remain unique after hydration
    const nextSoNum =
      rehydrated.salesOrders.reduce((max, s) => {
        const n = Number.parseInt(s.id.replace(/\D/g, ""), 10);
        return Number.isFinite(n) ? Math.max(max, n) : max;
      }, 0) + 1;
    assert.equal(nextSoNum, 778);
  });

  it("shared Reset Demo Data snapshot clears both seed and user data on reload", () => {
    const seed = buildSeedPersistedState();
    const dirty: PersistedCrmState = {
      ...seed,
      deliveryChallans: [makeDc()],
      samples: [makeSample()],
      financialTransactions: [
        {
          id: "FIN-1",
          salesOrderId: "SO-002",
          partyName: "Vertex Hospitality Group",
          date: "2026-12-03",
          type: "Payment",
          amount: 1000,
          status: "Finalized",
        },
      ],
      followUps: [
        {
          id: "FU-1",
          partyName: "Vertex Hospitality Group",
          dueDate: "2026-12-20",
          title: "Follow-up",
          completed: false,
        },
      ],
      procurementState: {
        ...seed.procurementState,
        stockByItem: { ...seed.procurementState.stockByItem, "ITEM-001": 90 },
        warehouseStockByItem: {
          ...seed.procurementState.warehouseStockByItem,
          "ITEM-001": 45,
        },
      },
    };

    // Actual shared reset path used by the UI
    const reset = buildEmptyPersistedState();
    const persistedAfterReset = serializePersistedState(reset);
    const reloaded = parsePersistedState(persistedAfterReset)!;

    assert.equal(reloaded.demoDataCleared, true);
    for (const records of [
      reloaded.leads, reloaded.enquiries, reloaded.customers, reloaded.quotations,
      reloaded.suppliers, reloaded.salesOrders, reloaded.finalOrders, reloaded.items,
      reloaded.deliveryChallans, reloaded.samples, reloaded.financialTransactions,
      reloaded.followUps, reloaded.budgetAllocations, reloaded.expenses,
      reloaded.procurementState.salesOrders, reloaded.procurementState.editableRows,
      reloaded.procurementState.submittedItems, reloaded.procurementState.purchaseOrders,
      reloaded.procurementState.allocations, reloaded.procurementState.grns,
      reloaded.procurementState.reconciliations, reloaded.procurementState.stockLedger,
    ]) {
      assert.deepEqual(records, []);
    }
    assert.deepEqual(reloaded.procurementState.stockByItem, {});
    assert.deepEqual(reloaded.procurementState.warehouseStockByItem, {});
    assert.deepEqual(reloaded.procurementState.storeStockByItem, {});
    assert.equal(reloaded.procurementState.nextPoSeq, 1);
    assert.equal(reloaded.priceListLastUpdated, "");
    assert.notEqual(
      serializePersistedState(dirty),
      serializePersistedState(reloaded)
    );
  });

  it("rejects invalid billing after hydration of previously billed quantities", () => {
    const state: PersistedCrmState = {
      ...buildSeedPersistedState(),
      deliveryChallans: [
        makeDc({
          items: [
            {
              itemId: "ITEM-001",
              qty: 20,
              warehouseQty: 20,
              storeQty: 0,
              returnedQty: 0,
              billedQty: 20,
              rate: 480,
            },
          ],
          status: "Billed",
        }),
      ],
    };
    const raw = serializePersistedState(state);
    const hydrated = parsePersistedState(raw)!;
    const attempt = applyFinalOrder(hydrated, {
      salesOrderId: "SO-002",
      partyName: "Vertex Hospitality Group",
      salesExecutive: "Siddharth Rao",
      dcIds: ["DC-900"],
    });
    assert.ok(attempt.error);
    assertUnchanged(hydrated, attempt.state);
  });
});

it("balances the other facility for Express Bill only", () => {
  const line = { itemId: "wire", qty: 1.2, warehouseQty: 0, storeQty: 0 };
  const split = updateRegularSlipSplit(line, "warehouseQty", 0.9, true);
  assert.deepEqual(split, { ...line, warehouseQty: 0.9, storeQty: 0.3 });
  assert.deepEqual(updateRegularSlipSplit(split, "storeQty", 0.2, true), {
    ...line, warehouseQty: 1, storeQty: 0.2,
  });
  assert.deepEqual(updateRegularSlipSplit(split, "storeQty", 0, true), {
    ...line, warehouseQty: 1.2, storeQty: 0,
  });
  assert.deepEqual(updateRegularSlipSplit(split, "warehouseQty", 1.3, true), {
    ...line, warehouseQty: 1.3, storeQty: 0.3,
  });
  assert.deepEqual(updateRegularSlipSplit(line, "warehouseQty", 0.9, false), {
    ...line, warehouseQty: 0.9, storeQty: 0,
  });
});

it("Regular Slip previews pending stock and applies the selected split only once", () => {
  const params: Parameters<typeof validateAndPrepareFinalOrder>[0] = {
    salesOrders: [{
      id: "SO-001",
      quotationId: "",
      partyName: "Customer",
      salesExecutive: "Executive",
      date: "2026-12-05",
      status: "Confirmed",
      items: [
        { id: "line-1", itemId: "light", qty: 13, rate: 100 },
        { id: "line-2", itemId: "service", qty: 1, rate: 50, accessoryQuantities: { wire: 4 } },
      ],
    }],
    deliveryChallans: [{
      id: "DC-001", salesOrderId: "SO-001", partyName: "Customer", date: "2026-12-05", status: "Issued",
      items: [{ itemId: "light", qty: 3, warehouseQty: 3, storeQty: 0, returnedQty: 0, billedQty: 0 }],
    }],
    finalOrders: [],
    warehouseStock: { light: 6, wire: 1 },
    storeStock: { light: 8, wire: 4 },
    fulfilledBySoItem: { light: 3 },
    itemUoms: { light: "PCS", wire: "Meter" },
    itemMeta: {
      light: { itemCode: "L", itemName: "Light" },
      wire: { itemCode: "W", itemName: "Wire" },
      service: { itemCode: "S", itemName: "Service", maintainStock: false },
    },
    input: {
      salesOrderId: "SO-001",
      partyName: "Customer",
      salesExecutive: "Executive",
      billingScope: "Sales Order",
      dcIds: ["DC-001"],
    },
  };
  const preview = validateAndPrepareFinalOrder({ ...params, preview: true });
  assert.equal(preview.error, undefined);
  assert.deepEqual(params.warehouseStock, { light: 6, wire: 1 });
  assert.deepEqual(preview.allocationLines.map(({ itemId, parentItemId, qty, warehouseQty, storeQty }) =>
    [itemId, parentItemId, qty, warehouseQty, storeQty]), [
    ["light", undefined, 10, 6, 4],
    ["wire", "service", 4, 1, 3],
  ]);

  const draftLines = prepareRegularSlipDraftLines(preview.allocationLines);
  assert.deepEqual(draftLines.map(({ warehouseQty, storeQty }) => [warehouseQty, storeQty]), [[0, 0], [0, 0]]);
  const incomplete = validateAndPrepareFinalOrder({
    ...params, input: { ...params.input, regularSlip: { id: "REG-001-1", lines: draftLines } },
  });
  assert.match(incomplete.error ?? "", /Enter a valid Warehouse and Store split/);
  assert.deepEqual(incomplete.warehouseStock, params.warehouseStock);

  const regularSlip = {
    id: "REG-001-1",
    lines: draftLines.map((line) => line.itemId === "light"
      ? updateRegularSlipSplit(line, "warehouseQty", 2, true)
      : updateRegularSlipSplit(line, "storeQty", 4, true)),
  };
  assert.deepEqual(prepareRegularSlipDraftLines(preview.allocationLines, regularSlip.lines), regularSlip.lines);
  const [changedLine] = prepareRegularSlipDraftLines([{ ...preview.allocationLines[0], qty: 9 }], regularSlip.lines);
  assert.deepEqual([changedLine.warehouseQty, changedLine.storeQty], [0, 0]);

  const input = { ...params.input, regularSlip };
  const failed = validateAndPrepareFinalOrder({ ...params, input, storeStock: { light: 8, wire: 3 } });
  assert.match(failed.error ?? "", /Insufficient Store stock/);
  assert.equal(failed.finalOrder, null);
  assert.deepEqual(failed.warehouseStock, params.warehouseStock);
  assert.deepEqual(failed.storeStock, { light: 8, wire: 3 });

  const result = validateAndPrepareFinalOrder({ ...params, input });
  assert.ok(result.finalOrder);
  assert.deepEqual(result.finalOrder.regularSlip, regularSlip);
  assert.equal(result.deliveryChallans[0].items[0].billedQty, 3);
  assert.equal(result.finalOrder.items?.filter((line) => line.itemId === "light").reduce((qty, line) => qty + line.qty, 0), 13);
  assert.deepEqual(result.warehouseStock, { light: 4, wire: 1 });
  assert.deepEqual(result.storeStock, { light: 0, wire: 0 });

  const retried = validateAndPrepareFinalOrder({ ...params, input, finalOrders: [result.finalOrder] });
  assert.match(retried.error ?? "", /already been submitted/);
});

it("requires an explicit accessory choice for each service on a new Regular Slip without blocking its preview", () => {
  const service = { itemId: "service", qty: 1, rate: 50, nonStock: true };
  const params: Parameters<typeof validateAndPrepareFinalOrder>[0] = {
    salesOrders: [{
      id: "SO-001", quotationId: "", partyName: "Customer", salesExecutive: "Executive",
      date: "2026-12-05", status: "Confirmed", items: [{ id: "line-1", ...service }],
    }],
    deliveryChallans: [],
    finalOrders: [],
    warehouseStock: { wire: 4 },
    storeStock: {},
    fulfilledBySoItem: {},
    itemUoms: { wire: "PCS" },
    itemMeta: {
      service: { itemCode: "S", itemName: "ITC", maintainStock: false },
      wire: { itemCode: "W", itemName: "Wire" },
    },
    input: {
      salesOrderId: "SO-001", partyName: "Customer", salesExecutive: "Executive",
      billingScope: "Slip", directItems: [service],
    },
  };
  assert.equal(validateAndPrepareFinalOrder({ ...params, preview: true }).error, undefined);

  const regularSlip = { id: "REG-001", lines: [] };
  for (const services of [undefined, [{ itemId: "service", accessories: [] }]]) {
    const result = validateAndPrepareFinalOrder({
      ...params, input: { ...params.input, regularSlip: { ...regularSlip, services } },
    });
    assert.match(result.error ?? "", /Tag an accessory for ITC/);
    assert.equal(result.finalOrder, null);
    assert.deepEqual(result.warehouseStock, { wire: 4 });
  }

  const services = [{ itemId: "service", accessories: [{ itemId: "wire", warehouseQty: 2, storeQty: 0 }] }];
  const result = validateAndPrepareFinalOrder({
    ...params, input: { ...params.input, regularSlip: { ...regularSlip, services } },
  });
  assert.equal(result.error, undefined);
  assert.deepEqual(result.finalOrder?.regularSlip?.services, services);
  assert.deepEqual(result.warehouseStock, { wire: 2 });
  assert.deepEqual(params.warehouseStock, { wire: 4 });

  const noAccessories = [{ itemId: "service", accessories: [], noAccessoriesUsed: true }];
  for (const billingScope of ["Slip", "Sales Order"] as const) {
    const issued = validateAndPrepareFinalOrder({
      ...params,
      input: { ...params.input, billingScope, regularSlip: { ...regularSlip, services: noAccessories } },
    });
    assert.ok(issued.finalOrder, issued.error);
    assert.equal(issued.finalOrder.totalExGst, 50);
    assert.deepEqual(issued.finalOrder.regularSlip?.services, noAccessories);
    assert.deepEqual(issued.accessoryDeductions, []);
    assert.deepEqual(issued.warehouseStock, params.warehouseStock);
  }
  const conflict = validateAndPrepareFinalOrder({
    ...params,
    input: { ...params.input, regularSlip: { ...regularSlip, services: [{ ...services[0], noAccessoriesUsed: true }] } },
  });
  assert.match(conflict.error ?? "", /not both/);
  assert.deepEqual(conflict.warehouseStock, params.warehouseStock);
});

function makeCombinedBillingParams(): Parameters<typeof validateAndPrepareFinalOrder>[0] {
  return {
    salesOrders: [{
      id: "SO-001", quotationId: "", partyName: "Customer", salesExecutive: "Executive",
      date: "2026-12-05", status: "Confirmed",
      items: [{ id: "product", itemId: "light", qty: 20, rate: 110 }, { id: "itc", itemId: "service", qty: 1, rate: 50 }],
    }],
    deliveryChallans: [makeDc({
      id: "DC-001", salesOrderId: "SO-001", partyName: "Customer",
      items: [{ itemId: "light", qty: 7, warehouseQty: 7, storeQty: 0, returnedQty: 1, billedQty: 2, rate: 100 }],
      services: [{ itemId: "service", accessories: [] }],
    })],
    samples: [makeSample({
      id: "SMP-001", salesOrderId: "SO-001", partyName: "Customer",
      items: [{ itemId: "light", qty: 4, warehouseQty: 4, storeQty: 0, returnedQty: 1, convertedQty: 0, rate: 120 }],
    })],
    finalOrders: [],
    warehouseStock: { light: 10 },
    storeStock: { light: 2 },
    fulfilledBySoItem: { light: 9 },
    itemUoms: { light: "PCS" },
    itemMeta: {
      light: { itemCode: "L", itemName: "Light" },
      service: { itemCode: "S", itemName: "ITC", maintainStock: false },
    },
    input: {
      salesOrderId: "SO-001", partyName: "Customer", salesExecutive: "Executive",
      billingScope: "Slip", dcIds: ["DC-001"], sampleIds: ["SMP-001"],
      directItems: [{ itemId: "light", qty: 5, rate: 110 }],
      regularSlip: { id: "REG-001", lines: [{ itemId: "light", qty: 5, warehouseQty: 3, storeQty: 2 }] },
    },
  };
}

it("preserves a DC's explicit no-accessories choice and bills the service without stock movement", () => {
  const base = makeCombinedBillingParams();
  const service = { itemId: "service", accessories: [], noAccessoriesUsed: true };
  assert.match(getServiceAccessoryError({ ...service, noAccessoriesUsed: undefined }) ?? "", /No accessories used/);
  assert.equal(getServiceAccessoryError(service), undefined);
  const dc = { ...base.deliveryChallans[0], items: [], services: [service] };
  const state = cloneState({ ...buildEmptyPersistedState(), deliveryChallans: [dc] });
  assert.deepEqual(state.deliveryChallans[0].services, [service]);
  const result = validateAndPrepareFinalOrder({
    ...base,
    deliveryChallans: state.deliveryChallans,
    input: {
      salesOrderId: dc.salesOrderId, partyName: dc.partyName, salesExecutive: "Executive",
      billingScope: "Slip", dcIds: [dc.id],
    },
  });
  assert.ok(result.finalOrder, result.error);
  assert.equal(result.finalOrder.totalExGst, 50);
  assert.equal(result.deliveryChallans[0].status, "Billed");
  assert.deepEqual(result.deliveryChallans[0].services, [service]);
  assert.deepEqual(result.accessoryDeductions, []);
  assert.deepEqual(result.warehouseStock, base.warehouseStock);
  assert.deepEqual(result.storeStock, base.storeStock);
});

it("Express Bill always bills the full pending service amount after a partial bill", () => {
  const base = makeCombinedBillingParams();
  const service = base.salesOrders[0].items[1];
  const params = {
    ...base,
    salesOrders: [{ ...base.salesOrders[0], items: [service] }],
    deliveryChallans: [],
    samples: [],
  };
  const party = { salesOrderId: "SO-001", partyName: "Customer", salesExecutive: "Executive" };
  const partial = validateAndPrepareFinalOrder({
    ...params,
    input: { ...party, billingScope: "Slip", directItems: [service], serviceAmounts: { service: 19.95 } },
  });
  assert.ok(partial.finalOrder, partial.error);
  assert.equal(partial.finalOrder.totalExGst, 19.95);

  const express = {
    ...params,
    finalOrders: [partial.finalOrder],
    input: { ...party, billingScope: "Sales Order" as const, regularSlip: { id: "REG-001", lines: [] } },
  };
  const preview = validateAndPrepareFinalOrder({ ...express, preview: true });
  assert.equal(preview.error, undefined);
  assert.deepEqual(preview.billedItems.map(({ itemId, rate }) => [itemId, rate]), [["service", 30.05]]);
  const committed = validateAndPrepareFinalOrder({
    ...express,
    input: { ...express.input, serviceAmounts: { service: 0.01 } },
  });
  assert.ok(committed.finalOrder, committed.error);
  assert.deepEqual(committed.finalOrder.items, preview.billedItems);
  assert.equal(committed.finalOrder.totalExGst, 30.05);
  assert.equal(committed.completesSalesOrder, true);
  assert.deepEqual(committed.warehouseStock, params.warehouseStock);
  assert.deepEqual(committed.storeStock, params.storeStock);
});

it("Express Bill restores omitted products and services from legacy drafts", () => {
  const base = makeCombinedBillingParams();
  const params = {
    ...base,
    deliveryChallans: [],
    samples: [],
    fulfilledBySoItem: {},
    warehouseStock: { light: 20, wire: 4 },
    itemMeta: { ...base.itemMeta, wire: { itemCode: "W", itemName: "Wire" } },
    input: {
      salesOrderId: "SO-001", partyName: "Customer", salesExecutive: "Executive",
      billingScope: "Sales Order" as const,
      directItems: [],
      services: [],
    },
  };
  const draft = { id: "REG-001", lines: [], excludedDirectItemIds: ["light"] };
  const incomplete = validateAndPrepareFinalOrder({ ...params, input: { ...params.input, regularSlip: draft } });
  assert.match(incomplete.error ?? "", /quantities to issue have changed/);
  assert.deepEqual(incomplete.warehouseStock, params.warehouseStock);

  const preview = validateAndPrepareFinalOrder({ ...params, preview: true });
  assert.equal(preview.error, undefined);
  assert.deepEqual(preview.billedItems.map(({ itemId, qty }) => [itemId, qty]), [["light", 20], ["service", 1]]);
  assert.deepEqual(preview.directServiceIds, ["service"]);
  const restored = { ...draft, lines: preview.allocationLines };
  const missingTag = validateAndPrepareFinalOrder({ ...params, input: { ...params.input, regularSlip: restored } });
  assert.match(missingTag.error ?? "", /Tag an accessory for ITC/);
  const committed = validateAndPrepareFinalOrder({
    ...params,
    input: {
      ...params.input,
      regularSlip: restored,
      services: [{ itemId: "service", accessories: [{ itemId: "wire", warehouseQty: 1, storeQty: 0 }] }],
    },
  });
  assert.ok(committed.finalOrder, committed.error);
  assert.deepEqual(committed.finalOrder.items, preview.billedItems);
  assert.deepEqual(committed.warehouseStock, { light: 0, wire: 3 });
});

it("Express Bill includes a service on an issued DC without deducting its accessories again", () => {
  const base = makeCombinedBillingParams();
  const services = [{ itemId: "service", accessories: [{ itemId: "wire", warehouseQty: 1, storeQty: 0 }] }];
  const result = validateAndPrepareFinalOrder({
    ...base,
    salesOrders: [{ ...base.salesOrders[0], items: [base.salesOrders[0].items[1]] }],
    deliveryChallans: [{ ...base.deliveryChallans[0], items: [], services }],
    samples: [],
    warehouseStock: { wire: 3 },
    input: {
      salesOrderId: "SO-001", partyName: "Customer", salesExecutive: "Executive",
      billingScope: "Sales Order", dcIds: ["DC-001"],
      regularSlip: { id: "REG-001", lines: [], services },
    },
  });
  assert.ok(result.finalOrder, result.error);
  assert.deepEqual(result.directServiceIds, []);
  assert.deepEqual(result.finalOrder.items?.map(({ itemId, rate }) => [itemId, rate]), [["service", 50]]);
  assert.equal(result.deliveryChallans[0].servicesBilled, true);
  assert.deepEqual(result.warehouseStock, { wire: 3 });
});

it("previews only billable quantities from each slip and the chosen unissued quantities before combined billing", () => {
  const params = makeCombinedBillingParams();
  const allocation = validateAndPrepareFinalOrder({
    ...params,
    preview: true,
    input: {
      ...params.input, dcIds: undefined, sampleIds: undefined, regularSlip: undefined,
      directItems: [{ itemId: "light", qty: 11, rate: 110 }],
    },
  });
  assert.equal(allocation.error, undefined);
  assert.deepEqual(prepareRegularSlipDraftLines(allocation.allocationLines), [
    { itemId: "light", parentItemId: undefined, qty: 11, warehouseQty: 0, storeQty: 0 },
  ]);
  assert.deepEqual(allocation.billedItems.map((line) => [line.itemId, line.dcId, line.sampleId]), [
    ["light", undefined, undefined],
  ]);

  const preview = validateAndPrepareFinalOrder({ ...params, preview: true });
  assert.equal(preview.error, undefined);
  assert.equal(preview.lockServiceAmounts, false);
  assert.deepEqual(preview.billedItems.map((line) => [line.itemId, line.dcId ?? line.sampleId, line.qty, line.rate]), [
    ["light", "DC-001", 4, 100],
    ["light", "SMP-001", 3, 120],
    ["light", undefined, 5, 110],
    ["service", undefined, 1, 50],
  ]);
  assert.equal(params.deliveryChallans[0].items[0].billedQty, 2);
  assert.deepEqual(params.warehouseStock, { light: 10 });

  const result = validateAndPrepareFinalOrder({ ...params, input: { ...params.input, serviceAmounts: { service: 20 } } });
  assert.equal(result.error, undefined);
  assert.equal(result.completesSalesOrder, false);
  const reviewedLines = preview.billedItems.map((line) => line.nonStock ? { ...line, rate: 20 } : line);
  assert.deepEqual(result.finalOrder?.items, reviewedLines);
  const totals = getFinalOrderTotals(reviewedLines);
  assert.deepEqual(totals, { totalExGst: 1330, totalAmount: 1569 });
  assert.equal(result.finalOrder?.totalAmount, totals.totalAmount);
  assert.deepEqual(result.warehouseStock, { light: 7 });
  assert.deepEqual(result.storeStock, { light: 0 });
});

it("locks service amounts when combined billing consumes all pending stock and slips", () => {
  const base = makeCombinedBillingParams();
  const prior = validateAndPrepareFinalOrder({
    ...base,
    input: {
      ...base.input, dcIds: undefined, sampleIds: undefined, regularSlip: undefined,
      directItems: [{ itemId: "service", qty: 1, rate: 50 }],
      serviceAmounts: { service: 19.95 },
    },
  });
  assert.ok(prior.finalOrder, prior.error);
  const params = {
    ...base,
    finalOrders: [prior.finalOrder],
    input: {
      ...base.input,
      directItems: [{ itemId: "light", qty: 11, rate: 110 }],
      regularSlip: { id: "REG-001", lines: [{ itemId: "light", qty: 11, warehouseQty: 9, storeQty: 2 }] },
    },
  };
  const preview = validateAndPrepareFinalOrder({ ...params, preview: true });
  assert.equal(preview.error, undefined);
  assert.equal(preview.lockServiceAmounts, true);
  assert.equal(preview.billedItems.find((line) => line.nonStock)?.rate, 30.05);

  const committed = validateAndPrepareFinalOrder({
    ...params,
    input: { ...params.input, serviceAmounts: { service: 0.01 } },
  });
  assert.ok(committed.finalOrder, committed.error);
  assert.deepEqual(committed.finalOrder.items, preview.billedItems);
  assert.equal(committed.completesSalesOrder, true);
  assert.equal(committed.finalOrder.status, "Draft");
  assert.equal(committed.finalOrder.billingScope, "Slip");
  assert.deepEqual(committed.finalOrder.dcIds, ["DC-001"]);
  assert.deepEqual(committed.finalOrder.sampleIds, ["SMP-001"]);
  assert.deepEqual(committed.warehouseStock, { light: 1 });
  assert.deepEqual(committed.storeStock, { light: 0 });

  const partial = validateAndPrepareFinalOrder({
    ...params,
    input: { ...params.input, sampleIds: [], serviceAmounts: { service: 10 } },
  });
  assert.ok(partial.finalOrder, partial.error);
  assert.equal(partial.lockServiceAmounts, false);
  assert.equal(partial.completesSalesOrder, false);
  assert.equal(partial.finalOrder.items?.find((line) => line.nonStock)?.rate, 10);
  assert.equal(partial.samples[0].items[0].finalOrderQty, undefined);

  const withUnselectedService = validateAndPrepareFinalOrder({
    ...params,
    salesOrders: [{
      ...base.salesOrders[0],
      items: [...base.salesOrders[0].items, { id: "installation", itemId: "installation", qty: 1, rate: 100 }],
    }],
    itemMeta: { ...base.itemMeta, installation: { itemCode: "I", itemName: "Installation", maintainStock: false } },
  });
  assert.ok(withUnselectedService.finalOrder, withUnselectedService.error);
  assert.equal(withUnselectedService.lockServiceAmounts, true);
  assert.equal(withUnselectedService.completesSalesOrder, false);
  assert.ok(!withUnselectedService.finalOrder.items?.some((line) => line.itemId === "installation"));
});

it("completes full Regular Slip billing without issued slips and keeps partial billing editable", () => {
  const base = makeCombinedBillingParams();
  const [product, service] = base.salesOrders[0].items;
  const params = {
    ...base,
    salesOrders: [{ ...base.salesOrders[0], items: [{ ...product, qty: 10 }, service] }],
    deliveryChallans: [],
    samples: [],
    fulfilledBySoItem: {},
  };
  const withAllocation = (warehouseQty: number, storeQty: number) => ({
    ...base.input,
    dcIds: undefined,
    sampleIds: undefined,
    directItems: [{ ...product, qty: warehouseQty + storeQty }, service],
    regularSlip: { id: "REG-001", lines: [{ itemId: product.itemId, qty: warehouseQty + storeQty, warehouseQty, storeQty }] },
    services: [{ itemId: service.itemId, accessories: [], noAccessoriesUsed: true }],
  });
  const input = withAllocation(8, 2);
  const preview = validateAndPrepareFinalOrder({ ...params, input, preview: true });
  assert.equal(preview.error, undefined);
  assert.equal(preview.lockServiceAmounts, true);
  const full = validateAndPrepareFinalOrder({ ...params, input: { ...input, serviceAmounts: { service: 20 } } });
  assert.ok(full.finalOrder, full.error);
  assert.equal(full.completesSalesOrder, true);
  assert.equal(full.finalOrder.status, "Draft");
  assert.equal(full.finalOrder.items?.find((line) => line.nonStock)?.rate, service.rate);

  const partial = validateAndPrepareFinalOrder({
    ...params,
    input: { ...withAllocation(7, 2), serviceAmounts: { service: 20 } },
  });
  assert.ok(partial.finalOrder, partial.error);
  assert.equal(partial.lockServiceAmounts, false);
  assert.equal(partial.completesSalesOrder, false);
  assert.equal(partial.finalOrder.items?.find((line) => line.nonStock)?.rate, 20);

  const stockOnly = validateAndPrepareFinalOrder({
    ...params,
    input: { ...input, directItems: input.directItems.slice(0, 1), services: undefined },
  });
  assert.ok(stockOnly.finalOrder, stockOnly.error);
  assert.equal(stockOnly.completesSalesOrder, false);
});

it("completes billing from the last issued slips without deducting stock again", () => {
  const base = makeCombinedBillingParams();
  const [product, service] = base.salesOrders[0].items;
  const input = {
    ...base.input, directItems: undefined, regularSlip: undefined,
  };
  const params = {
    ...base,
    salesOrders: [{ ...base.salesOrders[0], items: [{ ...product, qty: 9 }, service] }],
    // The sample's three net issued units aren't in the procurement fulfilment yet.
    fulfilledBySoItem: { light: 6 },
    input,
  };

  const preview = validateAndPrepareFinalOrder({ ...params, preview: true });
  assert.equal(preview.error, undefined);
  assert.equal(preview.lockServiceAmounts, true);
  const full = validateAndPrepareFinalOrder({ ...params, input: { ...input, serviceAmounts: { service: 20 } } });
  assert.ok(full.finalOrder, full.error);
  assert.equal(full.completesSalesOrder, true);
  assert.equal(full.finalOrder.status, "Draft");
  assert.equal(full.finalOrder.regularSlip, undefined);
  assert.equal(full.finalOrder.items?.find((line) => line.nonStock)?.rate, service.rate);
  assert.deepEqual(full.warehouseStock, base.warehouseStock);
  assert.deepEqual(full.storeStock, base.storeStock);

  for (const partialParams of [
    { ...params, input: { ...input, sampleIds: [], serviceAmounts: { service: 20 } } },
    { ...params, salesOrders: base.salesOrders, input: { ...input, serviceAmounts: { service: 20 } } },
  ]) {
    const partial = validateAndPrepareFinalOrder(partialParams);
    assert.ok(partial.finalOrder, partial.error);
    assert.equal(partial.lockServiceAmounts, false);
    assert.equal(partial.completesSalesOrder, false);
    assert.equal(partial.finalOrder.items?.find((line) => line.nonStock)?.rate, 20);
  }
});

it("bills one selected unissued item without billing open DCs, samples, or their services", () => {
  const params = makeCombinedBillingParams();
  const input = { ...params.input, dcIds: undefined, sampleIds: undefined };
  const preview = validateAndPrepareFinalOrder({ ...params, input, preview: true });
  assert.equal(preview.error, undefined);
  assert.deepEqual(preview.billedItems, [
    { itemId: "light", qty: 5, rate: 110, warehouseQty: 3, storeQty: 2 },
  ]);
  const result = validateAndPrepareFinalOrder({ ...params, input });
  assert.equal(result.error, undefined);
  assert.deepEqual(result.finalOrder?.items, preview.billedItems);
  assert.deepEqual(result.deliveryChallans, params.deliveryChallans);
  assert.deepEqual(result.samples, params.samples);
  assert.equal(result.finalOrder?.dcIds, undefined);
  assert.equal(result.finalOrder?.sampleIds, undefined);

  const allUnissuedStock = validateAndPrepareFinalOrder({
    ...params,
    input: {
      ...input,
      directItems: [{ itemId: "light", qty: 11, rate: 110 }],
      regularSlip: { id: "REG-001", lines: [{ itemId: "light", qty: 11, warehouseQty: 9, storeQty: 2 }] },
    },
  });
  assert.ok(allUnissuedStock.finalOrder, allUnissuedStock.error);
  assert.equal(allUnissuedStock.lockServiceAmounts, false);
  assert.equal(allUnissuedStock.completesSalesOrder, false);
});
