/**
 * Shared user-facing formatters for dates, currency, and quantities.
 * Prefer these over ad-hoc toLocaleString / ISO date display.
 */

const DATE_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Parse `YYYY-MM-DD` or ISO datetime into local calendar parts. */
function parseDateParts(
  value: string | Date | null | undefined
): { y: number; m: number; d: number } | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return {
      y: value.getFullYear(),
      m: value.getMonth(),
      d: value.getDate(),
    };
  }
  const isoDay = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (isoDay) {
    return {
      y: Number(isoDay[1]),
      m: Number(isoDay[2]) - 1,
      d: Number(isoDay[3]),
    };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    y: parsed.getFullYear(),
    m: parsed.getMonth(),
    d: parsed.getDate(),
  };
}

/** Document dates: `22 Nov 2026`. Returns em dash for missing/invalid. */
export function formatDate(
  value: string | Date | null | undefined,
  fallback = "—"
): string {
  const parts = parseDateParts(value);
  if (!parts) return fallback;
  return `${parts.d} ${DATE_MONTHS[parts.m]} ${parts.y}`;
}

/** Timestamps: `22 Nov 2026, 04:30 PM`. */
export function formatDateTime(
  value: string | Date | null | undefined,
  fallback = "—"
): string {
  if (value == null || value === "") return fallback;
  const date =
    value instanceof Date ? value : new Date(value.includes("T") ? value : value);
  if (Number.isNaN(date.getTime())) {
    // Fall back to date-only formatting for plain YYYY-MM-DD
    return formatDate(value, fallback);
  }
  const day = formatDate(date, fallback);
  if (day === fallback) return fallback;
  const time = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${day}, ${time}`;
}

/** Indian Rupee: `₹1,00,000.00` with fixed 2 decimals by default. */
export function formatCurrency(
  value: number | null | undefined,
  options?: { decimals?: number; fallback?: string }
): string {
  const fallback = options?.fallback ?? "—";
  if (value == null || Number.isNaN(value)) return fallback;
  const decimals = options?.decimals ?? 2;
  return `₹${value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * Quantity display. Whole numbers for PCS-like UOMs; otherwise up to 3 decimals.
 * Missing values render as em dash; actual zero renders as `0`.
 */
export function formatQty(
  value: number | null | undefined,
  uom?: string | null,
  fallback = "—"
): string {
  if (value == null || Number.isNaN(value)) return fallback;
  const unit = (uom ?? "").trim().toUpperCase();
  const wholeUnits =
    !unit ||
    unit === "PCS" ||
    unit === "PC" ||
    unit === "NOS" ||
    unit === "NO";
  if (wholeUnits || Number.isInteger(value)) {
    return value.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }
  return value.toLocaleString("en-IN", {
    maximumFractionDigits: 3,
    minimumFractionDigits: 0,
  });
}

/** Canonical document ID prefixes used across the ERP (user-facing). */
export const DOCUMENT_ID_PREFIXES = {
  enquiry: "ENQ",
  quotation: "QTN",
  salesOrder: "SO",
  deliveryChallan: "DC",
  finalOrder: "FO",
  sample: "SMP",
  regularSlip: "REG",
  materialReturn: "MR",
  salesReturn: "SR",
  purchaseList: "PL",
  purchaseOrder: "PO",
  grn: "GRN",
  stockReconciliation: "ADJ",
  customer: "CUST",
  supplier: "SUP",
  item: "ITEM",
  mockItem: "MOCK",
  payment: "FIN",
  creditNote: "CN",
  received: "RCV",
  refund: "RFD",
  expense: "EXP",
  budgetAllocation: "BGT",
  lead: "LEAD",
} as const;

export function formatStockAdjustmentId(id: string): string {
  return id.replace(/^REC-(?=\d+$)/i, `${DOCUMENT_ID_PREFIXES.stockReconciliation}-`);
}

/** Next padded id from an existing list, e.g. FO-004. */
export function nextDocumentId(
  prefix: string,
  existingIds: Iterable<string>,
  pad = 3,
  minimumSequence = 1
): string {
  let max = minimumSequence - 1;
  const re = new RegExp(`^${prefix}-(\\d+)$`, "i");
  for (const id of existingIds) {
    const match = re.exec(id);
    if (!match) continue;
    const n = Number.parseInt(match[1], 10);
    if (Number.isFinite(n)) max = Math.max(max, n);
  }
  return `${prefix}-${String(max + 1).padStart(pad, "0")}`;
}
