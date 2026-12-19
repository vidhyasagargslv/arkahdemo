export interface EnquiryLineItem {
  id: string;
  itemId: string;
  qty: number;
  remarks?: string;
}

export interface EnquiryItemInput {
  id: string;
  item: string;
  qty: string;
  notes: string;
}

export function parseEnquiryItems(rows: EnquiryItemInput[], nonStockIds: ReadonlySet<string> = new Set()): EnquiryLineItem[] | null {
  const selected = rows.filter((row) => row.item.trim());
  if (selected.some((row) => !nonStockIds.has(row.item.trim()) && (!Number.isFinite(Number(row.qty)) || Number(row.qty) <= 0))) {
    return null;
  }
  return selected.map((row) => ({
    id: row.id,
    itemId: row.item.trim(),
    qty: nonStockIds.has(row.item.trim()) ? 1 : Number(row.qty),
    remarks: row.notes.trim() || undefined,
  }));
}

export interface Enquiry {
  id: string;
  partyName: string;
  type: "Company" | "Individual";
  salesExecutive: string;
  date: string;
  status: "Draft" | "Submitted" | "Cancelled" | "Lost";
  lostReason?: string;
  items?: EnquiryLineItem[];
  requirements?: string;
}

export const initialEnquiries: Enquiry[] = [
  {
    id: "ENQ-001",
    partyName: "Aarav Mehta",
    type: "Company",
    salesExecutive: "Vikram Desai",
    date: "2026-11-28",
    status: "Draft",
  },
  {
    id: "ENQ-002",
    partyName: "Studio Axis Architects",
    type: "Company",
    salesExecutive: "Vikram Desai",
    date: "2026-11-27",
    status: "Submitted",
  },
  {
    id: "ENQ-003",
    partyName: "Priya Nair",
    type: "Individual",
    salesExecutive: "Neha Kulkarni",
    date: "2026-11-25",
    status: "Submitted",
  },
];
