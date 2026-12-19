import assert from "node:assert/strict";
import { it } from "node:test";
import { newDraftHref } from "../new-draft-href";

it("assigns a fresh draft identifier on every new record action", () => {
  const route = "/dashboard/selling/sales-order/new";
  const first = new URL(newDraftHref(route), "http://localhost");
  const second = new URL(newDraftHref(first.href), "http://localhost");
  assert.equal(first.pathname, route);
  assert.ok(first.searchParams.get("draft"));
  assert.notEqual(second.searchParams.get("draft"), first.searchParams.get("draft"));
  assert.equal(second.searchParams.getAll("draft").length, 1);
});

it("preserves repeated queue selections and nested return URLs", () => {
  const returnTo = "/dashboard/buying/grn/new?draft=grn-1&supplierDraft=return-1";
  const params = new URLSearchParams({ returnTo });
  params.append("queue", "queue-1");
  params.append("queue", "queue-2");
  const url = new URL(newDraftHref(`/dashboard/buying/supplier/new?${params}`, "supplier-1"), "http://localhost");
  assert.equal(url.searchParams.get("returnTo"), returnTo);
  assert.deepEqual(url.searchParams.getAll("queue"), ["queue-1", "queue-2"]);
  assert.equal(url.searchParams.get("draft"), "supplier-1");
});
