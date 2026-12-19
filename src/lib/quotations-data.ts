import type { Enquiry } from "./enquiries-data";
import type { Item } from "./items-data";
import { DOCUMENT_ID_PREFIXES, nextDocumentId } from "./format";

export interface QuotationLineItem {
  id: string;
  itemId: string;
  accessoryItemIds?: string[];
  accessoryQuantities?: Record<string, number>;
  qty: number;
  rate: number;
  remarks?: string;
  splitName?: string;
  splitQty?: string;
}

export interface Quotation {
  id: string;
  enquiryId: string;
  partyName: string;
  salesExecutive: string;
  date: string;
  status: "Draft" | "Submitted";
  remarks?: string;
  termsAndConditions?: string;
  enableSplit?: boolean;
  items?: QuotationLineItem[];
}

/** Return only the parent item rows for Sales Orders; split rows are allocations of the parent quantity. */
export function getQuotationSalesOrderItems(
  quotation: Pick<Quotation, "enableSplit" | "items">
): QuotationLineItem[] {
  return (quotation.items ?? []).filter(
    (line) => !line.splitName?.trim() && !line.splitQty?.trim()
  );
}

export function quotationAccessoryQuantities(line?: QuotationLineItem) {
  if (!line?.accessoryItemIds?.length) return undefined;
  return Object.fromEntries(line.accessoryItemIds.map((id) => [
    id, line.accessoryQuantities?.[id] ?? 1,
  ]));
}

export type QuotationSubmissionBlockReason = "lead" | "mock";

export function isMockQuotationItemId(itemId: string): boolean {
  return itemId.startsWith(`${DOCUMENT_ID_PREFIXES.mockItem}-`);
}

export function resolveConvertedQuotationItemId(
  itemId: string,
  items: Item[]
): string {
  if (!isMockQuotationItemId(itemId)) return itemId;

  const mockItem = items.find(
    (item) => item.id === itemId && item.status === "Converted"
  );
  if (!mockItem) return itemId;

  const linkedItem = mockItem.convertedToItemId
    ? items.find((item) => item.id === mockItem.convertedToItemId)
    : undefined;
  const matchingItem =
    linkedItem ??
    items.find(
      (item) =>
        !isMockQuotationItemId(item.id) &&
        item.itemName.trim().toLowerCase() ===
          mockItem.itemName.trim().toLowerCase()
    );

  return matchingItem?.id ?? itemId;
}

export function getQuotationSubmissionBlockReason(
  partyKind: string,
  itemIds: string[]
): QuotationSubmissionBlockReason | null {
  if (partyKind === "lead") {
    return "lead";
  }

  if (itemIds.some(isMockQuotationItemId)) {
    return "mock";
  }

  return null;
}

export function getQuotationSubmissionBlockMessage(
  reason: QuotationSubmissionBlockReason
): string {
  return reason === "lead"
    ? "Convert the Lead to a Customer before submitting this quotation."
    : "Convert Mock Items to regular Items before submitting this quotation.";
}

export function generateEnquiryQuotation(
  enquiry: Enquiry,
  quotations: Quotation[]
): Quotation[] {
  const linked = quotations.find((quote) => quote.enquiryId === enquiry.id);
  const items = (enquiry.items ?? []).map((line) => ({ ...line, rate: 0 }));

  if (linked) {
    if (linked.status !== "Draft" || linked.items?.length || !items.length) {
      return quotations;
    }
    return quotations.map((quote) =>
      quote.id === linked.id ? { ...quote, items } : quote
    );
  }

  return [
    {
      id: nextDocumentId(DOCUMENT_ID_PREFIXES.quotation, quotations.map((quote) => quote.id)),
      enquiryId: enquiry.id,
      partyName: enquiry.partyName,
      salesExecutive: enquiry.salesExecutive,
      date: enquiry.date,
      status: "Draft",
      items,
    },
    ...quotations,
  ];
}
