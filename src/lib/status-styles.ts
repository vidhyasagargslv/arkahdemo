/**
 * Shared status badge tones used across list tables, headers, and drawers.
 * Preserve these exact color tokens — they match the established glass/warm UI.
 */

export const STATUS_TONE = {
  danger:
    "rounded-full border-0 bg-[#FEE2E2] px-2.5 py-0.5 font-medium text-[#B91C1C] dark:border dark:border-[#e24c4c]/30 dark:bg-[#e24c4c]/15 dark:text-[#e24c4c]",
  info: "rounded-full border-0 bg-[#DBEAFE] px-2.5 py-0.5 font-medium text-[#1D4ED8] dark:border dark:border-[#3b82f6]/30 dark:bg-[#3b82f6]/15 dark:text-[#60a5fa]",
  purple:
    "rounded-full border-0 bg-[#F3E8FF] px-2.5 py-0.5 font-medium text-[#7E22CE] dark:border dark:border-[#a855f7]/30 dark:bg-[#a855f7]/15 dark:text-[#c084fc]",
  success:
    "rounded-full border-0 bg-[#ECFDF3] px-2.5 py-0.5 font-medium text-[#027A48] dark:border dark:border-[#2f9e44]/30 dark:bg-[#2f9e44]/20 dark:text-[#40c057]",
  successAlt:
    "rounded-full border-0 bg-[#DCFCE7] px-2.5 py-0.5 font-medium text-[#15803D] dark:border dark:border-[#2f9e44]/30 dark:bg-[#2f9e44]/20 dark:text-[#40c057]",
  warning:
    "rounded-full border-0 bg-[#FFF4E5] px-2.5 py-0.5 font-medium text-[#B54708] dark:border dark:border-[#f59e0b]/30 dark:bg-[#f59e0b]/15 dark:text-[#fbbf24]",
  muted:
    "rounded-full border-0 bg-[#F3F4F6] px-2.5 py-0.5 font-medium text-[#4B5563] dark:bg-white/10 dark:text-zinc-400",
  indigo:
    "rounded-full border-0 bg-[#E0E7FF] px-2.5 py-0.5 font-medium text-[#3730A3] dark:border dark:border-[#6366f1]/30 dark:bg-[#6366f1]/15 dark:text-[#818cf8]",
} as const;

export type StatusTone = keyof typeof STATUS_TONE;

/** Map a business status label to the shared visual tone. */
export function statusToneFor(status: string): StatusTone {
  const s = status.trim().toLowerCase();

  if (
    s === "draft" ||
    s === "lost" ||
    s === "inactive" ||
    s === "over budget" ||
    s === "unpaid" ||
    s === "failure"
  ) {
    return "danger";
  }

  if (s === "confirmed") {
    return "purple";
  }

  if (
    s === "submitted" ||
    s === "open" ||
    s === "issued" ||
    s === "in progress" ||
    s === "pending" ||
    s === "active enquiry" ||
    s === "partially allocated"
  ) {
    return "info";
  }

  if (
    s === "completed" ||
    s === "paid" ||
    s === "fully allocated" ||
    s === "active" ||
    s === "success" ||
    s === "matched" ||
    s === "within budget" ||
    s === "available" ||
    s === "saved" ||
    s === "converted"
  ) {
    return "success";
  }

  if (
    s === "partial" ||
    s === "partially paid" ||
    s === "warning" ||
    s === "low stock" ||
    s === "unmatched" ||
    s === "not saved" ||
    s === "unallocated"
  ) {
    return "warning";
  }

  if (
    s === "queued" ||
    s === "purchase queue" ||
    s === "under allocated"
  ) {
    return "indigo";
  }

  if (s === "cancelled" || s === "canceled") {
    return "muted";
  }

  return "muted";
}

export function statusBadgeClass(
  status: string,
  options?: { tone?: StatusTone; compact?: boolean }
): string {
  const tone = options?.tone ?? statusToneFor(status);
  const base = STATUS_TONE[tone];
  if (!options?.compact) return base;
  return base
    .replace("px-2.5", "px-2")
    .replace("py-0.5", "py-0")
    .replace("font-medium", "text-[11px] font-medium");
}

/**
 * @deprecated Prefer `<ListSearchInput />` — frost on raw inputs is unreliable.
 * Kept for pages still styling Input directly; prefer the wrapper component.
 */
export const LIST_SEARCH_INPUT_CLASS =
  "border-border/60 !bg-white/50 pl-9 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9)] backdrop-blur-xl dark:!bg-white/10";

/** Empty table cell styling. */
export const EMPTY_TABLE_CELL_CLASS =
  "h-24 text-center text-sm text-muted-foreground";

/** Shared glass table shell. */
export const GLASS_TABLE_SHELL_CLASS =
  "overflow-hidden rounded-lg border border-border/60 bg-background/35 backdrop-blur-md";

/**
 * Default row-add (+) icon button — filled light-blue square used on Purchase List.
 * Use for last-row "Add item" actions next to remove (X).
 */
export const ADD_ROW_ICON_BUTTON_CLASS =
  "h-7 w-7 shrink-0 rounded-md bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD] dark:bg-[#0ea5e9]/20 dark:text-[#38bdf8] dark:hover:bg-[#0ea5e9]/30";
