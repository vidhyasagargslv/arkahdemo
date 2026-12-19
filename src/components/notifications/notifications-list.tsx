"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Bell, Clock } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useCrmStore, type AppNotification } from "@/lib/crm-store";

function notificationRecordHref(notification: AppNotification) {
  if (notification.href) return notification.href;
  if (!notification.recordId) return undefined;
  const routes: Record<string, string> = {
    Enquiry: "/dashboard/crm/enquiry",
    Quotation: "/dashboard/selling/quotation",
    "Sales Order": "/dashboard/selling/sales-order",
    "Final Order": "/dashboard/selling/final-order",
  };
  const route = notification.stage && routes[notification.stage];
  return route ? `${route}/${encodeURIComponent(notification.recordId)}` : undefined;
}

export function NotificationsList({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { notifications } = useCrmStore();

  function openNotification(notification: AppNotification) {
    const recordHref = notificationRecordHref(notification);
    if (!recordHref) return;
    const destination = new URL(recordHref, window.location.origin);
    if (notification.activityId) {
      destination.searchParams.set("followUp", notification.activityId);
    }
    onNavigate?.();
    const href = destination.pathname + destination.search;
    if (destination.pathname === window.location.pathname && notification.activityId) {
      window.history.pushState(null, "", href);
      window.dispatchEvent(new CustomEvent("open-follow-up", { detail: notification.activityId }));
    } else {
      router.push(href);
    }
  }

  const grouped = React.useMemo(() => {
    const map = new Map<string, AppNotification[]>();
    for (const notif of notifications) {
      const key = notif.recordId ?? "General";
      const list = map.get(key) ?? [];
      list.push(notif);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [notifications]);

  return (
    <div className="space-y-4">
      {notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-border/60 bg-background/35 py-12 text-center backdrop-blur-md">
          <Bell
            className="mb-2 h-6 w-6 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-foreground">
            No notifications yet
          </p>
          <p className="text-xs text-muted-foreground">
            Scheduled follow-ups will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map(([recordId, items]) => {
            const first = items[0];
            const firstHref = notificationRecordHref(first);
            return (
              <div
                key={recordId}
                className="rounded-lg border border-border/60 bg-background/35 p-4 backdrop-blur-md"
              >
                <div className="mb-3 flex items-center justify-between border-b border-border/50 pb-2.5">
                  <div className="flex items-center gap-2.5">
                    {firstHref ? (
                      <Link
                        href={first.activityId ? `${firstHref}${firstHref.includes("?") ? "&" : "?"}followUp=${encodeURIComponent(first.activityId)}` : firstHref}
                        onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                          event.preventDefault();
                          openNotification(first);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#C2410C] dark:text-[#FFD39A] underline-offset-4 hover:underline"
                      >
                        <span>{recordId}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {recordId}
                      </span>
                    )}
                    {first.stage && (
                      <Badge
                        variant="secondary"
                        className="h-4 px-1.5 text-[10px]"
                      >
                        {first.stage}
                      </Badge>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {items.length} {items.length === 1 ? "follow-up" : "follow-ups"}
                  </span>
                </div>

                <div className="divide-y divide-border/40">
                  {items.map((notif) => (
                    <div
                      key={notif.id}
                      onClick={() => openNotification(notif)}
                      tabIndex={notificationRecordHref(notif) ? 0 : undefined}
                      role={notificationRecordHref(notif) ? "link" : undefined}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && event.key === "Enter") {
                          openNotification(notif);
                        }
                      }}
                      className={`-mx-2 flex items-start justify-between gap-3 rounded-md px-2 py-2.5 transition-colors ${
                        notificationRecordHref(notif) ? "cursor-pointer hover:bg-white/5" : ""
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              notif.read ? "bg-foreground/20 dark:bg-white/20" : "bg-[#C2410C] dark:bg-[#FFD39A]"
                            }`}
                            aria-hidden="true"
                          />
                          <Tooltip>
                            <TooltipTrigger className="shrink-0 rounded-full">
                              <Avatar className="h-9 w-9 border border-border">
                                <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
                                  {(notif.author ?? "DM")
                                    .slice(0, 2)
                                    .toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              {notif.author ?? "demo"}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium text-foreground">
                            {notif.title}
                          </p>
                          <p className="text-sm text-foreground/80">
                            {notif.message}
                          </p>
                        </div>
                      </div>
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {notif.time}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
