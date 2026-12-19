"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ListSearchInput } from "@/components/ui/list-search-input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import ReflectiveCard from "@/components/ReflectiveCard";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { statusBadgeClass } from "@/lib/status-styles";
import { filterLifecycleRecords, type FinancialTransactionRecord, type SalesOrderRecord } from "@/lib/sales-lifecycle-engine";
import { getQuotationSalesOrderItems, type Quotation } from "@/lib/quotations-data";
import type { Item } from "@/lib/items-data";

type BucketId =
  | "enquiry"
  | "sales-quotation"
  | "sales-order"
  | "final-order"
  | "lost";

interface KanbanCard {
  id: string;
  partyName: string;
  salesExecutive: string;
  backupExecutive?: string;
  date: string;
  bucket: BucketId;
  href?: string;
  paymentStatus?: "Paid" | "Partial" | "Unpaid";
  tallyStatus?: "Tagged" | "Pending";
}

function getPaymentStatus({
  financialTransactions,
  order,
  quotation,
  salesOrderId,
  quotationId,
  enquiryId,
  items,
}: {
  financialTransactions: FinancialTransactionRecord[];
  order?: SalesOrderRecord;
  quotation?: Quotation;
  salesOrderId?: string;
  quotationId?: string;
  enquiryId?: string;
  items: Item[];
}): "Paid" | "Partial" | "Unpaid" {
  const lines = order?.items.length
    ? order.items
    : quotation
      ? getQuotationSalesOrderItems(quotation)
      : [];
  const amountDue = Math.round(lines.reduce((total, line) => {
    const quantity = items.find((item) => item.id === line.itemId)?.maintainStock === false
      ? 1
      : line.qty;
    return total + quantity * line.rate;
  }, 0) * 1.18);
  const paymentsReceived = filterLifecycleRecords(financialTransactions, {
    salesOrderId: order?.id ?? salesOrderId,
    quotationId: quotation?.id ?? quotationId,
    enquiryId: quotation?.enquiryId || enquiryId,
  })
    .filter((transaction) => transaction.type === "Payment" && transaction.status === "Finalized")
    .reduce((total, transaction) => total + transaction.amount, 0);

  if (paymentsReceived <= 0) return "Unpaid";
  return amountDue > 0 && paymentsReceived < amountDue ? "Partial" : "Paid";
}

import { useCrmStore } from "@/lib/crm-store";

const buckets: { id: BucketId; title: string }[] = [
  { id: "enquiry", title: "Enquiry" },
  { id: "sales-quotation", title: "Sales Quotation" },
  { id: "sales-order", title: "Sales Order" },
  { id: "final-order", title: "Final Order" },
  { id: "lost", title: "Lost" },
];

export function WorkflowKanban() {
  const router = useRouter();
  const {
    enquiries,
    quotations,
    salesOrders,
    finalOrders,
    financialTransactions,
    items,
  } = useCrmStore();
  const [searchQuery, setSearchQuery] = React.useState("");
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const dragState = React.useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    hasDragged: false,
  });

  const filteredCards = React.useMemo(() => {
    const cards: KanbanCard[] = [];
    const representedQuotes = new Set<string>();
    const representedOrders = new Set<string>();
    const representedFinalOrders = new Set<string>();

    const latestStageFor = (input: {
      enquiryId?: string;
      quotationId?: string;
      salesOrderId?: string;
      partyName: string;
      salesExecutive: string;
      backupExecutive?: string;
      date: string;
      id: string;
      href: string;
    }): KanbanCard => {
      const quote = input.quotationId
        ? quotations.find((record) => record.id === input.quotationId)
        : input.enquiryId
          ? quotations.find((record) => record.enquiryId === input.enquiryId)
          : undefined;
      const quotationId = input.quotationId || quote?.id;
      const resolvedOrder = salesOrders.find((record) => {
        if (record.status === "Cancelled") return false;
        if (input.salesOrderId) return record.id === input.salesOrderId;
        return Boolean(
          (quotationId && record.quotationId === quotationId) ||
          (input.enquiryId && record.enquiryId === input.enquiryId)
        );
      });
      const linkedFinalOrders = finalOrders.filter((record) => {
        const orderId = resolvedOrder?.id ?? input.salesOrderId;
        if (orderId) return record.salesOrderId === orderId;
        return Boolean(quotationId && record.quotationId === quotationId);
      });
      const finalOrder =
        linkedFinalOrders.find((record) => record.status === "Submitted") ??
        linkedFinalOrders[0];

      if (finalOrder) {
        representedFinalOrders.add(finalOrder.id);
        if (resolvedOrder) representedOrders.add(resolvedOrder.id);
        const paymentStatus = getPaymentStatus({
          financialTransactions,
          order: resolvedOrder,
          quotation: quote,
          salesOrderId: finalOrder.salesOrderId,
          quotationId: finalOrder.quotationId,
          enquiryId: input.enquiryId,
          items,
        });
        return {
          ...input,
          id: finalOrder.id,
          partyName: finalOrder.partyName,
          salesExecutive: finalOrder.salesExecutive,
          date: finalOrder.date,
          bucket: "final-order",
          href: `/dashboard/selling/final-order/${finalOrder.id}`,
          paymentStatus,
          tallyStatus: finalOrder.tallyInvoiceId?.trim() ? "Tagged" : "Pending",
        };
      }
      if (resolvedOrder) {
        representedOrders.add(resolvedOrder.id);
        return {
          ...input,
          id: resolvedOrder.id,
          partyName: resolvedOrder.partyName,
          salesExecutive: resolvedOrder.salesExecutive,
          backupExecutive: resolvedOrder.backupExecutive,
          date: resolvedOrder.date,
          bucket: "sales-order",
          href: `/dashboard/selling/sales-order/${resolvedOrder.id}`,
          paymentStatus: getPaymentStatus({
            financialTransactions,
            order: resolvedOrder,
            quotation: quote,
            salesOrderId: resolvedOrder.id,
            quotationId,
            enquiryId: input.enquiryId,
            items,
          }),
        };
      }
      if (quote) {
        representedQuotes.add(quote.id);
        return {
          ...input,
          id: quote.id,
          partyName: quote.partyName,
          salesExecutive: quote.salesExecutive,
          date: quote.date,
          bucket: "sales-quotation",
          href: `/dashboard/selling/quotation/${quote.id}`,
          paymentStatus: getPaymentStatus({
            financialTransactions,
            quotation: quote,
            quotationId: quote.id,
            enquiryId: input.enquiryId,
            items,
          }),
        };
      }
      return { ...input, bucket: "enquiry" };
    };

    for (const record of enquiries) {
      const card = {
        id: record.id,
        partyName: record.partyName,
        salesExecutive: record.salesExecutive,
        date: record.date,
        enquiryId: record.id,
        href: `/dashboard/crm/enquiry/${record.id}`,
      };
      cards.push(
        record.status === "Lost"
          ? { ...card, bucket: "lost" }
          : latestStageFor(card)
      );
    }

    for (const record of quotations) {
      if (representedQuotes.has(record.id)) continue;
      const linkedEnquiry = enquiries.some((enquiry) => enquiry.id === record.enquiryId);
      if (linkedEnquiry) continue;
      cards.push(
        latestStageFor({
          id: record.id,
          partyName: record.partyName,
          salesExecutive: record.salesExecutive,
          date: record.date,
          quotationId: record.id,
          enquiryId: record.enquiryId || undefined,
          href: `/dashboard/selling/quotation/${record.id}`,
        })
      );
    }

    for (const record of salesOrders) {
      if (representedOrders.has(record.id) || record.status === "Cancelled") continue;
      const linkedQuote = quotations.some((quote) => quote.id === record.quotationId);
      const linkedEnquiry = enquiries.some((enquiry) => enquiry.id === record.enquiryId);
      if (linkedQuote || linkedEnquiry) continue;
      cards.push(
        latestStageFor({
          id: record.id,
          partyName: record.partyName,
          salesExecutive: record.salesExecutive,
          backupExecutive: record.backupExecutive,
          date: record.date,
          quotationId: record.quotationId || undefined,
          salesOrderId: record.id,
          href: `/dashboard/selling/sales-order/${record.id}`,
        })
      );
    }

    for (const record of finalOrders) {
      if (representedFinalOrders.has(record.id)) continue;
      const hasLinkedOrder = salesOrders.some(
        (order) => order.id === record.salesOrderId && order.status !== "Cancelled"
      );
      const hasLinkedQuote = quotations.some((quote) => quote.id === record.quotationId);
      if (hasLinkedOrder || hasLinkedQuote) continue;
      const order = salesOrders.find((candidate) => candidate.id === record.salesOrderId);
      const quotation = quotations.find((candidate) => candidate.id === record.quotationId);
      cards.push({
        id: record.id,
        partyName: record.partyName,
        salesExecutive: record.salesExecutive,
        date: record.date,
        bucket: "final-order",
        href: `/dashboard/selling/final-order/${record.id}`,
        tallyStatus: record.tallyInvoiceId?.trim() ? "Tagged" : "Pending",
        paymentStatus: getPaymentStatus({
          financialTransactions,
          order,
          quotation,
          salesOrderId: record.salesOrderId,
          quotationId: record.quotationId,
          enquiryId: quotation?.enquiryId,
          items,
        }),
      });
    }
    const tokens = searchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return cards;

    return cards.filter((card) => {
      const searchable = [
        card.id,
        card.partyName,
        card.salesExecutive,
        card.date,
      ]
        .join(" ")
        .toLowerCase();
      return tokens.every((t) => searchable.includes(t));
    });
  }, [enquiries, quotations, salesOrders, finalOrders, financialTransactions, items, searchQuery]);

  return (
    <div className="space-y-4">
      <ListSearchInput
        placeholder="Search workflow..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <div
        ref={scrollRef}
        onMouseDown={(e) => {
          const el = scrollRef.current;
          if (!el) return;
          dragState.current = {
            isDown: true,
            startX: e.pageX - el.offsetLeft,
            scrollLeft: el.scrollLeft,
            hasDragged: false,
          };
        }}
        onMouseMove={(e) => {
          const el = scrollRef.current;
          if (!el || !dragState.current.isDown) return;
          const x = e.pageX - el.offsetLeft;
          const walk = x - dragState.current.startX;
          if (Math.abs(walk) > 5) {
            dragState.current.hasDragged = true;
          }
          el.scrollLeft = dragState.current.scrollLeft - walk;
        }}
        onMouseUp={() => {
          dragState.current.isDown = false;
        }}
        onMouseLeave={() => {
          dragState.current.isDown = false;
        }}
        className="flex cursor-grab touch-pan-x select-none gap-4 overflow-x-auto overscroll-x-contain pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden active:cursor-grabbing"
      >
        {buckets.map((bucket) => {
          const bucketCards = filteredCards.filter(
            (c) => c.bucket === bucket.id
          );
          return (
            <div
              key={bucket.id}
              className="flex min-h-[26rem] w-72 shrink-0 flex-col rounded-lg border border-border/60 bg-background/35 p-3 backdrop-blur-md"
            >
              <div className="mb-3 flex items-center justify-between border-b border-border/50 pb-2">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  {bucket.title}
                </h2>
                <Badge
                  variant="secondary"
                  className={cn(
                    bucket.id === "lost" ? statusBadgeClass("Lost") : undefined
                  )}
                >
                  {bucketCards.length}
                </Badge>
              </div>

              <div className="flex flex-1 flex-col gap-2.5">
                {bucketCards.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No items
                  </p>
                ) : (
                  bucketCards.map((card) => (
                    <div
                      key={card.id}
                      onClick={() => {
                        if (!dragState.current.hasDragged && card.href) {
                          router.push(card.href);
                        }
                      }}
                      className="relative cursor-pointer"
                    >
                      <ReflectiveCard
                        name={card.partyName}
                        role=""
                        badge={card.id}
                        status={formatDate(card.date)}
                        idLabel=""
                        idValue=""
                        videoSrc={undefined}
                        onWebcamError={undefined}
                        statusBadges={[
                          ...(card.paymentStatus ? [
                            <Badge
                              key="payment-status"
                              variant="secondary"
                              className={cn(
                                "pointer-events-none",
                                statusBadgeClass(card.paymentStatus, { compact: true }),
                                card.paymentStatus === "Partial" && "bg-orange-200 text-orange-950 dark:bg-orange-500/20 dark:text-orange-300"
                              )}
                            >
                              {card.paymentStatus}
                            </Badge>,
                          ] : []),
                          ...(card.bucket === "final-order" && card.tallyStatus ? [
                            <Badge
                              key="tally-status"
                              variant="secondary"
                              className={cn(
                                "pointer-events-none",
                                statusBadgeClass(card.tallyStatus === "Tagged" ? "Completed" : "Pending", { compact: true })
                              )}
                            >
                              Tally {card.tallyStatus}
                            </Badge>,
                          ] : []),
                        ]}
                        style={{ height: "120px", minHeight: "120px" }}
                        className="w-full !h-[120px] !min-h-0"
                      >
                        {null}
                      </ReflectiveCard>

                      <div className="pointer-events-auto absolute bottom-2.5 right-3 z-20 flex items-center -space-x-1.5">
                        <Tooltip>
                          <TooltipTrigger className="rounded-full">
                            <Avatar className="h-9 w-9 border border-background">
                              <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
                                {card.salesExecutive
                                  .split(" ")
                                  .map((n) => n[0])
                                  .join("")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            Sales: {card.salesExecutive}
                          </TooltipContent>
                        </Tooltip>

                        {card.backupExecutive && (
                          <Tooltip>
                            <TooltipTrigger className="rounded-full">
                              <Avatar className="h-9 w-9 border border-background">
                                <AvatarFallback className="bg-secondary text-xs font-medium text-secondary-foreground">
                                  {card.backupExecutive
                                    .split(" ")
                                    .map((n) => n[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              Backup: {card.backupExecutive}
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
