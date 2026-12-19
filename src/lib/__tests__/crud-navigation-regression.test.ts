import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildSeedPersistedState,
  parsePersistedState,
  removeLegacySampleRecords,
  serializePersistedState,
} from "../crm-persistence";
import { parseEnquiryItems } from "../enquiries-data";
import { generateEnquiryQuotation } from "../quotations-data";
import { DOCUMENT_ID_PREFIXES, nextDocumentId } from "../format";
import { initialLeads } from "../leads-data";

describe("CRUD / navigation regression — document IDs & persistence", () => {
  it("allocates LEAD-004 after the three seed leads without colliding", () => {
    const nextId = nextDocumentId(
      DOCUMENT_ID_PREFIXES.lead,
      initialLeads.map((lead) => lead.id)
    );
    assert.equal(nextId, "LEAD-004");
  });

  it("uses max numeric suffix, not array length, after deletions", () => {
    const ids = ["LEAD-001", "LEAD-003", "LEAD-009"];
    assert.equal(nextDocumentId(DOCUMENT_ID_PREFIXES.lead, ids), "LEAD-010");
  });

  it("round-trips a user-created lead through persistence helpers", () => {
    const seed = buildSeedPersistedState();
    const createdLead = {
      id: nextDocumentId(
        DOCUMENT_ID_PREFIXES.lead,
        seed.leads.map((lead) => lead.id)
      ),
      name: "Regression Lead Co",
      mobile: "+91 9876543210",
      type: "Company" as const,
      tagExecutive: "Vikram Desai",
      address: "Hyderabad",
      registrationType: "Unregistered" as const,
      status: "Open" as const,
    };

    assert.equal(createdLead.id, "LEAD-004");

    const withLead = {
      ...seed,
      leads: [createdLead, ...seed.leads],
    };

    const raw = serializePersistedState(withLead);
    const hydrated = parsePersistedState(raw);
    assert.ok(hydrated);
    assert.ok(hydrated.leads.some((lead) => lead.id === "LEAD-004"));
    assert.equal(
      hydrated.leads.find((lead) => lead.id === "LEAD-004")?.name,
      "Regression Lead Co"
    );
  });

  it("round-trips new enquiry and quotation IDs through persistence", () => {
    const seed = buildSeedPersistedState();
    const enquiryId = nextDocumentId(
      DOCUMENT_ID_PREFIXES.enquiry,
      seed.enquiries.map((enquiry) => enquiry.id)
    );
    const quotationId = nextDocumentId(
      DOCUMENT_ID_PREFIXES.quotation,
      seed.quotations.map((quotation) => quotation.id)
    );

    assert.equal(enquiryId, "ENQ-004");
    assert.ok(quotationId.startsWith("QTN-"));

    const next = {
      ...seed,
      enquiries: [
        {
          id: enquiryId,
          partyName: "Regression Lead Co",
          type: "Company" as const,
          salesExecutive: "Vikram Desai",
          date: "2026-12-03",
          status: "Draft" as const,
        },
        ...seed.enquiries,
      ],
      quotations: [
        {
          id: quotationId,
          enquiryId,
          partyName: "Regression Lead Co",
          salesExecutive: "Vikram Desai",
          date: "2026-12-03",
          status: "Draft" as const,
          items: [],
        },
        ...seed.quotations,
      ],
    };

    const hydrated = parsePersistedState(serializePersistedState(next));
    assert.ok(hydrated);
    assert.ok(hydrated.enquiries.some((enquiry) => enquiry.id === enquiryId));
    assert.ok(
      hydrated.quotations.some((quotation) => quotation.id === quotationId)
    );
  });

  it("copies saved enquiry lines into the linked quotation once", () => {
    const seed = buildSeedPersistedState();
    const enquiry = {
      ...seed.enquiries[0],
      status: "Submitted" as const,
      items: parseEnquiryItems([
        { id: "req-1", item: "ITEM-002", qty: "3", notes: "Warm white" },
        { id: "req-2", item: "", qty: "1", notes: "" },
      ])!,
    };

    const quotations = generateEnquiryQuotation(enquiry, seed.quotations);
    const restored = parsePersistedState(serializePersistedState({
      ...seed,
      enquiries: [enquiry, ...seed.enquiries.slice(1)],
      quotations,
    }));
    assert.deepEqual(restored?.enquiries[0].items, enquiry.items);
    assert.equal(restored?.quotations[0].enquiryId, enquiry.id);
    assert.deepEqual(restored?.quotations[0].items, [
      { id: "req-1", itemId: "ITEM-002", qty: 3, rate: 0, remarks: "Warm white" },
    ]);
    assert.equal(generateEnquiryQuotation(enquiry, quotations), quotations);
    assert.equal(parseEnquiryItems([
      { id: "req-1", item: "ITEM-002", qty: "0", notes: "" },
    ]), null);
  });

  it("removes legacy samples without losing user records or their linked items", () => {
    const seed = buildSeedPersistedState();
    const clean = removeLegacySampleRecords(seed);
    assert.equal(clean.demoDataCleared, true);
    assert.deepEqual(clean.leads, []);
    assert.deepEqual(clean.items, []);
    assert.deepEqual(clean.quotations, []);
    assert.deepEqual(clean.procurementState.stockByItem, {});
    assert.deepEqual(clean.procurementState.grns, []);

    const userEnquiry = {
      ...seed.enquiries[0],
      id: "ENQ-004",
      partyName: "User-created Party",
      items: [{ id: "req-1", itemId: "ITEM-002", qty: 2 }],
    };
    const migrated = removeLegacySampleRecords({
      ...seed,
      enquiries: [...seed.enquiries, userEnquiry],
    });
    assert.deepEqual(migrated.enquiries, [userEnquiry]);
    assert.deepEqual(migrated.items.map((item) => item.id), ["ITEM-002"]);
    assert.equal(migrated.procurementState.stockByItem["ITEM-002"], 98);
    assert.equal(removeLegacySampleRecords(migrated), migrated);
  });

  it("keeps Final Order FO- prefix distinct from supplier INV references", () => {
    assert.equal(DOCUMENT_ID_PREFIXES.finalOrder, "FO");
    assert.notEqual(DOCUMENT_ID_PREFIXES.finalOrder, "INV");
    assert.equal(
      nextDocumentId(DOCUMENT_ID_PREFIXES.finalOrder, ["FO-001", "FO-002"]),
      "FO-003"
    );
  });
});
