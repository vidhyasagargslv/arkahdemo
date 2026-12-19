"use client";

import * as React from "react";
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  MoreVertical,
  Phone,
  Video,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { useCrmStore } from "@/lib/crm-store";
import { formatDate } from "@/lib/format";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const interactionTypes = [
  { id: "Call", label: "Call", icon: Phone },
  { id: "Chat", label: "Chat", icon: MessageCircle },
  { id: "Meet", label: "Meet", icon: Video },
  { id: "Visit", label: "Visit", icon: MapPin },
  { id: "Mail", label: "Mail", icon: Mail },
] as const;

type InteractionType = (typeof interactionTypes)[number]["id"];

export type SalesStage =
  | "Enquiry"
  | "Quotation"
  | "Sales Order"
  | "Final Order";

export interface ActivityItem {
  id: string;
  sourceRecordId?: string;
  author: string;
  stage?: SalesStage;
  interactionType?: InteractionType;
  action: string;
  dateLabel: string;
  timeLabel: string;
  timestampMs: number;
  enteredAtMs?: number;
  note?: string;
  isFollowUp?: boolean;
  outcome?: "Success" | "Failure";
}

function entryTime(item: ActivityItem) {
  const legacyEntryTime = item.id.match(/^act-(?:cn-)?(\d{13})$/)?.[1];
  return item.enteredAtMs ?? (legacyEntryTime ? Number(legacyEntryTime) : item.timestampMs);
}


const defaultActivities: ActivityItem[] = [];

function getCurrentTimeString() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function useOpenFollowUp(openTimeline: () => void) {
  React.useEffect(() => {
    function openFromUrl() {
      if (new URLSearchParams(window.location.search).has("followUp")) openTimeline();
    }
    openFromUrl();
    window.addEventListener("popstate", openFromUrl);
    window.addEventListener("open-follow-up", openTimeline);
    return () => {
      window.removeEventListener("popstate", openFromUrl);
      window.removeEventListener("open-follow-up", openTimeline);
    };
  }, [openTimeline]);
}

export function ActivityTimeline({
  initialItems = defaultActivities,
  canLog = true,
  stage = "Enquiry",
  recordId,
  recordHref,
}: {
  initialItems?: ActivityItem[];
  canLog?: boolean;
  stage?: SalesStage;
  recordId?: string;
  recordHref?: string;
}) {
  const {
    activitiesByRecord,
    quotations,
    salesOrders,
    finalOrders,
    addActivity,
    updateActivityOutcome,
    addNotification,
  } = useCrmStore();
  const [localItems, setLocalItems] =
    React.useState<ActivityItem[]>(initialItems);
  const cycleRecordIds = React.useMemo(() => {
    if (!recordId) return [];
    const included = new Set([recordId]);
    let changed = true;

    while (changed) {
      changed = false;
      const include = (id?: string) => {
        if (id && !included.has(id)) {
          included.add(id);
          changed = true;
        }
      };

      for (const quotation of quotations) {
        if (included.has(quotation.id) || included.has(quotation.enquiryId)) {
          include(quotation.id);
          include(quotation.enquiryId);
        }
      }
      for (const order of salesOrders) {
        if (
          included.has(order.id) ||
          included.has(order.quotationId) ||
          (order.enquiryId ? included.has(order.enquiryId) : false)
        ) {
          include(order.id);
          include(order.quotationId);
          include(order.enquiryId);
        }
      }
      for (const finalOrder of finalOrders) {
        if (
          included.has(finalOrder.id) ||
          included.has(finalOrder.salesOrderId) ||
          included.has(finalOrder.quotationId)
        ) {
          include(finalOrder.id);
          include(finalOrder.salesOrderId);
          include(finalOrder.quotationId);
        }
      }
    }

    return [...included];
  }, [finalOrders, quotations, recordId, salesOrders]);
  const items = React.useMemo(() => {
    if (!recordId) return [...localItems].sort((a, b) => entryTime(b) - entryTime(a));
    const cycleItems = cycleRecordIds.flatMap((sourceRecordId) =>
      (activitiesByRecord[sourceRecordId] ?? []).filter((item) => item.id !== `act-init-${sourceRecordId}`).map((item) => ({
        ...item,
        sourceRecordId,
      }))
    );
    const visibleItems = cycleItems.length
      ? cycleItems
      : initialItems.map((item) => ({ ...item, sourceRecordId: recordId }));
    return visibleItems.sort((a, b) => entryTime(b) - entryTime(a));
  }, [activitiesByRecord, cycleRecordIds, initialItems, localItems, recordId]);

  React.useEffect(() => {
    function focusFollowUp(activityId: string | null) {
      if (!activityId) return;
      const entry = document.getElementById(`timeline-${activityId}`);
      if (!entry) return;
      entry.focus({ preventScroll: true });
      entry.scrollIntoView({ block: "center" });
    }
    function onOpen(event: Event) {
      focusFollowUp((event as CustomEvent<string>).detail);
    }
    focusFollowUp(new URLSearchParams(window.location.search).get("followUp"));
    window.addEventListener("open-follow-up", onOpen);
    return () => window.removeEventListener("open-follow-up", onOpen);
  }, [items]);

  const timelineScrollRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const panel = timelineScrollRef.current;
    if (!panel) return;

    function updateFade() {
      if (!panel) return;
      const remaining = panel.scrollHeight - panel.clientHeight - panel.scrollTop;
      panel.style.setProperty("--timeline-fade-top", `${Math.min(24, Math.max(0, panel.scrollTop))}px`);
      panel.style.setProperty("--timeline-fade-bottom", `${Math.min(24, Math.max(0, remaining))}px`);
    }

    const observer = new ResizeObserver(updateFade);
    observer.observe(panel);
    panel.addEventListener("scroll", updateFade, { passive: true });
    updateFade();
    return () => {
      observer.disconnect();
      panel.removeEventListener("scroll", updateFade);
    };
  }, [items]);
  const [selectedType, setSelectedType] =
    React.useState<InteractionType>("Call");
  const [selectedDate, setSelectedDate] = React.useState<Date | undefined>(
    () => new Date()
  );
  const [selectedTime, setSelectedTime] = React.useState<string>(
    getCurrentTimeString
  );
  const [dateOpen, setDateOpen] = React.useState(false);
  const [timeOpen, setTimeOpen] = React.useState(false);
  const [remarks, setRemarks] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    function onCreateCnFollowup(e: Event) {
      const detail = (
        e as CustomEvent<{ cnRef: string; srId: string; date: string }>
      ).detail;
      if (!detail) return;
      const note = `Pending Credit Note ${detail.cnRef} for ${detail.srId}`;
      const newItem: ActivityItem = {
        id: `act-cn-${Date.now()}`,
        author: "System",
        stage,
        interactionType: "Call",
        action: "scheduled follow-up via",
        dateLabel: formatDate(new Date()),
        timeLabel: "Just now",
        timestampMs: Date.now(),
        note,
        isFollowUp: true,
      };
      if (recordId) {
        addActivity(recordId, newItem);
      } else {
        setLocalItems((prev) =>
          [newItem, ...prev].sort((a, b) => b.timestampMs - a.timestampMs)
        );
      }
      addNotification({
        author: "System",
        title: `Credit Note ${detail.cnRef} Pending`,
        message: note,
        stage,
        recordId,
        activityId: newItem.id,
        href: recordHref,
        time: "Today, Just now",
      });
    }

    window.addEventListener("create-cn-followup", onCreateCnFollowup);
    return () => {
      window.removeEventListener("create-cn-followup", onCreateCnFollowup);
    };
  }, [addActivity, addNotification, recordHref, recordId, stage]);

  const [hour24, minute] = selectedTime.split(":").map(Number);
  const isPm = (hour24 ?? 0) >= 12;
  const hour12 = ((hour24 ?? 0) % 12) || 12;
  const formattedTimeDisplay = `${String(hour12).padStart(2, "0")}:${String(minute ?? 0).padStart(2, "0")} ${isPm ? "PM" : "AM"}`;

  function updateTimePart(nextHour12: number, nextMinute: number, nextPm: boolean) {
    let h24 = nextHour12 % 12;
    if (nextPm) h24 += 12;
    setSelectedTime(
      `${String(h24).padStart(2, "0")}:${String(nextMinute).padStart(2, "0")}`
    );
  }

  function addEntry(kind: "log" | "follow-up") {
    setError(null);
    if (!canLog) {
      setError("Please fill required Details first.");
      return;
    }
    if (!remarks.trim()) {
      setError("Remarks is required.");
      return;
    }

    let timeLabel = "Just now";
    const enteredAtMs = Date.now();
    let timestampMs = enteredAtMs;
    if (selectedDate) {
      const [hours, minutes] = selectedTime.split(":").map(Number);
      const combined = new Date(selectedDate);
      if (!Number.isNaN(hours) && !Number.isNaN(minutes)) {
        combined.setHours(hours, minutes, 0, 0);
      }
      timestampMs = combined.getTime();
      timeLabel = combined.toLocaleTimeString(undefined, {
        timeStyle: "short",
      });
    }

    const dateLabel = formatDate(new Date(timestampMs));
    const action =
      kind === "log" ? "logged interaction via" : "scheduled follow-up via";

    const newItem: ActivityItem = {
      id: `act-${enteredAtMs}`,
      author: "demo",
      stage,
      interactionType: selectedType,
      action,
      dateLabel,
      timeLabel,
      timestampMs,
      enteredAtMs,
      note: remarks.trim().slice(0, 100),
      isFollowUp: kind === "follow-up",
    };

    if (recordId) {
      addActivity(recordId, newItem);
    } else {
      setLocalItems((prev) =>
        [newItem, ...prev].sort((a, b) => b.timestampMs - a.timestampMs)
      );
    }
    if (kind === "follow-up") {
      addNotification({
        author: "demo",
        title: `${selectedType} Follow-up Scheduled`,
        message: remarks.trim().slice(0, 100),
        stage,
        recordId,
        activityId: newItem.id,
        href: recordHref,
        time: `${dateLabel}, ${timeLabel}`,
      });
    }

    setRemarks("");
    setSelectedDate(new Date());
    setSelectedTime(getCurrentTimeString());
  }

  function handleAddActivity(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    addEntry("log");
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[2fr_3fr]">
      <div className="space-y-4 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </div>
        )}
        {/* Communication Via Button Group */}
        <div className="space-y-2">
          <Label>Communication Via</Label>
          <div
            role="group"
            aria-label="Communication via"
            className="grid w-full grid-cols-5 gap-1 rounded-lg border border-border/60 bg-background/35 p-1"
          >
            {interactionTypes.map((type) => {
              const Icon = type.icon;
              const isSelected = selectedType === type.id;
              return (
                <Button
                  key={type.id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedType(type.id)}
                  className={
                    isSelected
                      ? "bg-foreground/10 text-foreground transition-none active:translate-y-0 hover:bg-foreground/15 hover:text-foreground dark:bg-white/15 dark:text-white dark:hover:bg-white/20 dark:hover:text-white"
                      : "text-muted-foreground transition-none active:translate-y-0 hover:bg-foreground/5 hover:text-foreground dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
                  }
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {type.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Datetime Picker */}
        <div className="space-y-2">
            <Label>Date &amp; Time</Label>
            <div className="grid grid-cols-2 gap-3">
              <Popover open={dateOpen} onOpenChange={setDateOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 w-full justify-start border-border/60 !bg-background/35 px-2.5 font-normal"
                    >
                      <CalendarIcon
                        className="h-3.5 w-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>
                        {selectedDate
                          ? selectedDate.toLocaleDateString(undefined, {
                              dateStyle: "medium",
                            })
                          : "Pick a date"}
                      </span>
                    </Button>
                  }
                />
                <PopoverContent
                  align="start"
                  sideOffset={4}
                  className="w-[var(--anchor-width)] border-border/60 bg-background/85 p-2 backdrop-blur-xl"
                >
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => {
                      setSelectedDate(date);
                      setDateOpen(false);
                    }}
                    className="w-full p-0"
                  />
                </PopoverContent>
              </Popover>

              <Popover open={timeOpen} onOpenChange={setTimeOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      aria-label="Time"
                      className="h-8 w-full justify-start border-border/60 !bg-background/35 px-2.5 font-normal"
                    >
                      <Clock
                        className="h-3.5 w-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span>{formattedTimeDisplay}</span>
                    </Button>
                  }
                />
                <PopoverContent
                  align="start"
                  sideOffset={4}
                  className="w-[var(--anchor-width)] border-border/60 bg-background/85 p-2 backdrop-blur-xl"
                >
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                        <Button
                          key={h}
                          type="button"
                          size="sm"
                          variant={hour12 === h ? "secondary" : "ghost"}
                          className="h-7 w-full justify-center text-xs"
                          onClick={() => updateTimePart(h, minute ?? 0, isPm)}
                        >
                          {String(h).padStart(2, "0")}
                        </Button>
                      ))}
                    </div>

                    <div className="max-h-44 space-y-0.5 overflow-y-auto pr-1">
                      {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
                        <Button
                          key={m}
                          type="button"
                          size="sm"
                          variant={
                            Math.floor((minute ?? 0) / 5) * 5 === m
                              ? "secondary"
                              : "ghost"
                          }
                          className="h-7 w-full justify-center text-xs"
                          onClick={() => updateTimePart(hour12, m, isPm)}
                        >
                          {String(m).padStart(2, "0")}
                        </Button>
                      ))}
                    </div>

                    <div className="flex flex-col gap-1">
                      {(["AM", "PM"] as const).map((period) => {
                        const active = (period === "PM") === isPm;
                        return (
                          <Button
                            key={period}
                            type="button"
                            size="sm"
                            variant={active ? "secondary" : "ghost"}
                            className="h-7 w-full justify-center text-xs"
                            onClick={() => {
                              updateTimePart(
                                hour12,
                                minute ?? 0,
                                period === "PM"
                              );
                              setTimeOpen(false);
                            }}
                          >
                            {period}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>

        {/* Remarks (max 60 chars) */}
        <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="activity-remarks">
                Remarks <span className="text-[#e24c4c]">*</span>
              </Label>
              <span className="text-xs text-muted-foreground">
                {remarks.length}/100
              </span>
            </div>
            <Textarea
              id="activity-remarks"
              placeholder="Short remark (max 100 chars)"
              rows={3}
              maxLength={100}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value.slice(0, 100))}
              className="w-full border-border/60 !bg-background/35"
            />
          </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addEntry("follow-up")}
            className="border-[#C2410C]/35 bg-[#FFF4E5] text-[#B54708] hover:bg-[#FFE8CC] hover:text-[#9A3412] dark:border-[#FFD39A]/40 dark:bg-[#FFD39A]/15 dark:text-[#FFD39A] dark:hover:bg-[#FFD39A]/25 dark:hover:text-[#FFD39A]"
          >
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Schedule Follow up
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => addEntry("log")}
            className="border border-foreground/20 dark:border-white/15"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Log Interaction
          </Button>
        </div>
      </div>

      {/* Timeline (outside the card, grouped by date) */}
      <div className="space-y-5 pt-1">
        <h2 className="text-base font-semibold">Activity Timeline</h2>
        {items.length === 0 ? (
          <p className="rounded-lg border border-border/60 bg-background/35 p-6 text-sm text-muted-foreground">
            No activity logged yet.
          </p>
        ) : (
          <div
            ref={timelineScrollRef}
            role="region"
            aria-label="Activity entries"
            tabIndex={0}
            className="space-y-5 px-1 pb-3 lg:max-h-[calc(100dvh-12rem)] lg:overflow-y-auto lg:overscroll-y-contain lg:pr-3 lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden lg:[mask-image:linear-gradient(to_bottom,transparent,black_var(--timeline-fade-top,0px),black_calc(100%_-_var(--timeline-fade-bottom,0px)),transparent)]"
          >
          {items.reduce<{ dateLabel: string; groupItems: ActivityItem[] }[]>((groups, item) => {
          const dateLabel = formatDate(new Date(entryTime(item)));
          const last = groups[groups.length - 1];
          if (last?.dateLabel === dateLabel) {
            last.groupItems.push(item);
          } else {
            groups.push({ dateLabel, groupItems: [item] });
          }
          return groups;
        }, []).map(({ dateLabel, groupItems }, index) => (
          <div key={`${dateLabel}-${index}`} className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {dateLabel}
            </p>
            <div className="space-y-4 border-l border-white/20 pl-5">
              {groupItems.map((item) => {
                const matchedType = interactionTypes.find(
                  (t) => t.id === item.interactionType
                );
                const TypeIcon = matchedType?.icon;
                const activityDate = formatDate(new Date(item.timestampMs));
                const dateAndTime = [activityDate, item.timeLabel].filter(Boolean).join(", ");
                const timingLabel = item.isFollowUp
                  ? `Due ${dateAndTime}`
                  : activityDate !== dateLabel
                    ? dateAndTime
                    : item.timeLabel;

                return (
                  <div
                    key={`${item.sourceRecordId ?? recordId ?? "local"}-${item.id}`}
                    id={`timeline-${item.id}`}
                    tabIndex={-1}
                    className="relative space-y-1 rounded-md transition-colors focus:bg-foreground/5 focus:outline-none"
                  >
                    <span
                      className={`absolute -left-[25px] top-[13px] size-2.5 rounded-full ${
                        item.isFollowUp
                          ? item.outcome === "Success"
                            ? "bg-[#40c057]"
                            : item.outcome === "Failure"
                              ? "bg-[#e24c4c]"
                              : "bg-[#C2410C] dark:bg-[#FFD39A]"
                          : "border border-foreground/40 bg-background dark:border-white/40"
                      }`}
                      aria-hidden={!item.isFollowUp}
                      role={item.isFollowUp ? "img" : undefined}
                      aria-label={item.isFollowUp ? item.outcome ?? "Pending follow-up" : undefined}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                        <Tooltip>
                          <TooltipTrigger className="shrink-0 rounded-full">
                            <Avatar className="h-9 w-9 border border-border">
                              <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
                                {item.author.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {item.author}
                          </TooltipContent>
                        </Tooltip>
                        <span className="font-normal text-muted-foreground">
                          {item.action}
                        </span>
                        {TypeIcon && (
                          <span className="inline-flex items-center gap-1 text-foreground">
                            <TypeIcon
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>{item.interactionType}</span>
                          </span>
                        )}
                        {item.stage && (
                          <>
                            <span className="font-normal text-muted-foreground">
                              at
                            </span>
                            <Badge
                              variant="secondary"
                              className="h-4 px-1.5 text-[10px] font-medium"
                            >
                              {item.stage}
                            </Badge>
                            <span className="font-normal text-muted-foreground">
                              stage
                            </span>
                          </>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {timingLabel}
                        </span>
                        {item.isFollowUp && (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Follow-up outcome"
                                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                >
                                  <MoreVertical
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                </Button>
                              }
                            />
                            <DropdownMenuContent
                              align="end"
                              className="border-border/60 bg-background/85 backdrop-blur-xl"
                            >
                              <DropdownMenuItem
                                onClick={() => {
                                  if (recordId) {
                                    updateActivityOutcome(
                                      item.sourceRecordId ?? recordId,
                                      item.id,
                                      "Success"
                                    );
                                  } else {
                                    setLocalItems((prev) =>
                                      prev.map((p) =>
                                        p.id === item.id
                                          ? { ...p, outcome: "Success" }
                                          : p
                                      )
                                    );
                                  }
                                }}
                              >
                                Success
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  if (recordId) {
                                    updateActivityOutcome(
                                      item.sourceRecordId ?? recordId,
                                      item.id,
                                      "Failure"
                                    );
                                  } else {
                                    setLocalItems((prev) =>
                                      prev.map((p) =>
                                        p.id === item.id
                                          ? { ...p, outcome: "Failure" }
                                          : p
                                      )
                                    );
                                  }
                                }}
                                className="text-destructive focus:text-destructive"
                              >
                                Failure
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                    {item.note && (
                      <p className="wrap-anywhere text-sm text-foreground/90">{item.note}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          ))}
          </div>
        )}
      </div>
    </div>
  );
}
