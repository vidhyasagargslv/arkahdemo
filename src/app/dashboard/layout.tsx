"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Bell, ChevronDown, Moon, Plus, Search, Sun } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { NotificationsList } from "@/components/notifications/notifications-list";
import { BUDGET_USERS } from "@/lib/budget-users";
import { formatStockAdjustmentId } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newDraftHref } from "@/lib/new-draft-href";
import { SalesOrderEditContext } from "@/components/selling/sales-order-edit-context";
import { STATUS_TONE, statusBadgeClass } from "@/lib/status-styles";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import LightRays from "@/components/LightRays";
import { EnquiryNavigationProvider } from "@/components/crm/enquiry-creation-navigation";
import { CrmStoreProvider, useCrmStore } from "@/lib/crm-store";
import { navItems, profileOptions, subNavMap } from "@/lib/navigation";

function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const [approvedOrderId, setApprovedOrderId] = React.useState<string | null>(null);
  const [billingSelectionOrderId, setBillingSelectionOrderId] = React.useState<string | null>(null);
  const [newSalesOrderStatus, setNewSalesOrderStatus] = React.useState<string | null>(null);
  React.useLayoutEffect(() => {
    const updateAvailability = (event: Event) => {
      setNewSalesOrderStatus((event as CustomEvent<string | null>).detail);
    };
    window.addEventListener("new-sales-order-status", updateAvailability);
    return () => window.removeEventListener("new-sales-order-status", updateAvailability);
  }, []);
  const [confirmAction, setConfirmAction] = React.useState<
    "submit" | "cancel" | "lost" | null
  >(null);
  const [lostReason, setLostReason] = React.useState<string>("");
  const [lostOtherReason, setLostOtherReason] = React.useState<string>("");
  const pathname = usePathname();
  const {
    hydrated,
    leads,
    notifications,
    enquiries,
    quotations,
    salesOrders,
    finalOrders,
    purchaseOrders,
    reconciliations,
    budgetAllocations,
    grns,
    submitFinalOrder,
    saveEnquiry,
  } = useCrmStore();
  const adjustmentId = searchParams.get("adjustment");
  const currentAdjustment = adjustmentId && reconciliations.find((record) =>
    record.id === adjustmentId || formatStockAdjustmentId(record.id) === adjustmentId
  );
  const adjustmentEditable = adjustmentId === "new" || (currentAdjustment && currentAdjustment.status === "Draft");
  const unreadCount = notifications.filter((n) => !n.read).length;
  const [openSubNav, setOpenSubNav] = React.useState<string | null>(null);
  const [searchOpen, setSearchOpen] = React.useState<boolean>(false);
  const [notificationsOpen, setNotificationsOpen] =
    React.useState<boolean>(false);
  const [purchaseListSelectedCount, setPurchaseListSelectedCount] =
    React.useState<number>(0);
  const [purchaseQueueSelectedCount, setPurchaseQueueSelectedCount] =
    React.useState<number>(0);
  const [grnSubmitSummary, setGrnSubmitSummary] = React.useState<{
    matchedItems: number;
    inwardQty: number;
    excludedItems: number;
    excludedQty: number;
  }>({ matchedItems: 0, inwardQty: 0, excludedItems: 0, excludedQty: 0 });

  React.useEffect(() => {
    const onSelectionChange = (e: Event) => {
      const count =
        (e as CustomEvent<{ count: number }>).detail?.count ?? 0;
      setPurchaseListSelectedCount(count);
    };
    const onQueueSelectionChange = (e: Event) => {
      const count =
        (e as CustomEvent<{ count: number }>).detail?.count ?? 0;
      setPurchaseQueueSelectedCount(count);
    };
    const onGrnSummary = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          matchedItems: number;
          inwardQty: number;
          excludedItems: number;
          excludedQty: number;
        }>
      ).detail;
      if (detail) setGrnSubmitSummary(detail);
    };
    window.addEventListener(
      "purchase-list-selection-change",
      onSelectionChange
    );
    window.addEventListener(
      "purchase-queue-selection-change",
      onQueueSelectionChange
    );
    window.addEventListener("grn-submit-summary", onGrnSummary);
    return () => {
      window.removeEventListener(
        "purchase-list-selection-change",
        onSelectionChange
      );
      window.removeEventListener(
        "purchase-queue-selection-change",
        onQueueSelectionChange
      );
      window.removeEventListener("grn-submit-summary", onGrnSummary);
    };
  }, []);
  const [isFormDirty, setIsFormDirty] = React.useState<boolean>(() =>
    pathname.endsWith("/new")
  );

  React.useEffect(() => {
    setIsFormDirty(pathname.endsWith("/new"));
    if (pathname !== "/dashboard/buying/purchase-order") {
      setPurchaseQueueSelectedCount(0);
    }
  }, [pathname]);

  React.useEffect(() => {
    const handleDirty = (e: Event) => {
      const custom = e as CustomEvent<{ dirty: boolean }>;
      setIsFormDirty(Boolean(custom.detail?.dirty));
    };
    const markDirty = () => setIsFormDirty(true);
    const markSaved = () => {
      if (!pathname.startsWith("/dashboard/selling/sales-order/")) setIsFormDirty(false);
    };
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          '[role="option"], [role="checkbox"], [role="switch"], [role="radio"]'
        )
      ) {
        setIsFormDirty(true);
      }
    };

    window.addEventListener("form-dirty-change", handleDirty);
    window.addEventListener("form-dirty", handleDirty);
    window.addEventListener("save-sales-order", markSaved);
    document.addEventListener("input", markDirty, true);
    document.addEventListener("change", markDirty, true);
    document.addEventListener("click", handleClick, true);

    return () => {
      window.removeEventListener("form-dirty-change", handleDirty);
      window.removeEventListener("form-dirty", handleDirty);
      window.removeEventListener("save-sales-order", markSaved);
      document.removeEventListener("input", markDirty, true);
      document.removeEventListener("change", markDirty, true);
      document.removeEventListener("click", handleClick, true);
    };
  }, [pathname]);

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  // Parse /dashboard/[module]/[sub]/[action]
  const segments = pathname.split("/").filter(Boolean);
  const activeNav = segments[1] ?? "crm";
  const activeSub =
    segments[2] === "quotation" ? "sales-quotation" : segments[2];
  const activeAction = segments[3];

  const activeItem = navItems.find((item) => item.id === activeNav);
  const activeSubItem = subNavMap[activeNav]?.find(
    (option) => option.id === activeSub
  );

  const currentEnquiry =
    activeNav === "crm" &&
    activeSub === "enquiry" &&
    activeAction &&
    activeAction !== "new"
      ? enquiries.find((e) => e.id === activeAction)
      : undefined;
  const currentQuotation =
    activeNav === "selling" &&
    activeSub === "sales-quotation" &&
    activeAction &&
    activeAction !== "new"
      ? quotations.find((quotation) => quotation.id === activeAction)
      : undefined;

  const baseTitle =
    activeNav === "notifications"
      ? "Notifications"
      : activeSubItem
        ? `${activeItem?.label} / ${activeSubItem.label}`
        : activeItem?.label ?? "CRM";

  const headerTitle =
    activeAction === "new" ? `${baseTitle} / New` : baseTitle;

  return (
    <TooltipProvider>
      <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
        <div className="pointer-events-none fixed inset-0 z-0">
          {mounted && resolvedTheme === "light" ? (
            <div
              className="h-full w-full bg-cover bg-center bg-no-repeat"
              style={{
                backgroundImage: "url('/light-bg-spotlight.png')",
              }}
            />
          ) : (
            <LightRays
              raysOrigin="top-left"
              raysColor="#FFD39A"
              raysSpeed={1}
              lightSpread={1}
              rayLength={5}
              glow={0.9}
              haze={0.45}
              followMouse={false}
              mouseInfluence={0.1}
              rayDensity={1.3}
              tilt={-32}
              raySharpness={0.35}
              atmosphere={0}
              intensity={0.7}
              fadeDistance={1.6}
              saturation={1}
              noiseAmount={0}
              distortion={0}
              pulsating={false}
              cursorShadow={false}
              clickPulse={false}
              intro
              lightMode={false}
              style={{}}
            />
          )}
        </div>

        {/* Top-left brand + vertical divider + active section header + right action */}
        <header inert={!mounted || !hydrated} className="relative z-20 flex shrink-0 items-center justify-between gap-4 px-6 sm:px-8">
          <div className="flex items-center gap-6">
            <div className="inline-flex min-h-11 shrink-0 items-center pr-3 sm:-ml-2 sm:min-h-[52px]">
              <span className="text-2xl font-bold tracking-tight text-foreground drop-shadow-[0_2px_8px_rgba(99,102,241,0.12)] dark:drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                Arkah Lighting
              </span>
            </div>
            <span className="h-6 w-px bg-white/30" aria-hidden="true" />
            <h1 className="flex items-center gap-2 text-lg font-medium tracking-tight text-foreground/90 drop-shadow-[0_2px_8px_rgba(99,102,241,0.12)] dark:drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
              {activeNav === "notifications" ? (
                <span>Notifications</span>
              ) : (
                <>
                  <Link
                    href={`/dashboard/${activeNav}/${subNavMap[activeNav]?.[0]?.id ?? ""}`}
                    className="hover:text-foreground dark:hover:text-white transition-colors"
                  >
                    {activeItem?.label ?? "CRM"}
                  </Link>
                  {activeSubItem && (
                    <>
                      <span className="text-foreground/40 dark:text-white/40">/</span>
                      {activeAction ? (
                        <Link
                          href={`/dashboard/${activeNav}/${activeSubItem.id}`}
                          className="hover:text-foreground dark:hover:text-white transition-colors"
                        >
                          {activeSubItem.label}
                        </Link>
                      ) : (
                        <span>{activeSubItem.label}</span>
                      )}
                    </>
                  )}
                  {activeAction && (
                    <>
                      <span className="text-foreground/40 dark:text-white/40">/</span>
                      <span>
                        {activeAction === "new" ? "New" : activeAction}
                      </span>
                      {(() => {
                        const docStatus =
                          currentEnquiry?.status ??
                          (activeSub === "sales-quotation" &&
                          activeAction !== "new"
                            ? quotations.find((q) => q.id === activeAction)
                                ?.status
                            : activeSub === "sales-order" &&
                                activeAction !== "new"
                              ? salesOrders.find(
                                  (order) => order.id === activeAction
                                )?.status
                              : activeSub === "final-order"
                                ? activeAction === "new"
                                  ? "Draft"
                                  : (finalOrders.find(
                                      (f) => f.id === activeAction
                                    )?.status ?? "Draft")
                                : activeSub === "purchase-order"
                                  ? activeAction === "new"
                                    ? undefined
                                    : purchaseOrders.find(
                                        (p) => p.id === activeAction
                                      )?.status
                                  : activeSub === "grn"
                                    ? activeAction === "new"
                                      ? undefined
                                      : grns.find((g) => g.id === activeAction)
                                          ?.status
                                    : undefined);
                        if (!docStatus) return null;
                        return (
                          <Badge
                            variant="secondary"
                            className={cn("ml-1.5", statusBadgeClass(docStatus))}
                          >
                            {docStatus}
                          </Badge>
                        );
                      })()}
                      <Badge
                        variant="secondary"
                        className={cn(
                          "ml-1.5",
                          statusBadgeClass(
                            isFormDirty ? "Not Saved" : "Saved"
                          )
                        )}
                      >
                        {isFormDirty ? "Not Saved" : "Saved"}
                      </Badge>
                      {activeNav === "selling" && activeSub === "sales-order" &&
                        approvedOrderId === activeAction &&
                        (activeAction === "new"
                          ? newSalesOrderStatus === "Confirmed"
                          : salesOrders.some((order) => order.id === activeAction && order.status === "Confirmed")) && (
                          <Badge variant="secondary" className={cn("ml-1.5", STATUS_TONE.info)}>
                            Edit Approved
                          </Badge>
                        )}
                    </>
                  )}
                  {!activeAction &&
                    activeNav === "buying" &&
                    activeSub === "purchase-list" && (
                      <Badge
                        variant="secondary"
                        className={cn(
                          "ml-1.5",
                          statusBadgeClass(
                            isFormDirty ? "Not Saved" : "Saved"
                          )
                        )}
                      >
                        {isFormDirty ? "Not Saved" : "Saved"}
                      </Badge>
                    )}
                </>
              )}
            </h1>
          </div>

          {activeNav === "buying" && activeSub === "purchase-order" && (
            activeAction === "new" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => router.push("/dashboard/buying/purchase-order")}
                  className="shrink-0"
                >
                  Cancel
                </Button>
                <Button variant="saveSubmit"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("save-draft-purchase-order")
                    )
                  }
                  className="shrink-0"
                >
                  Save
                </Button>
                <Button
                  variant="saveSubmit"
                  onClick={() => setConfirmAction("submit")}
                  className="shrink-0"
                >
                  Submit
                </Button>
              </div>
            ) : activeAction ? (
              purchaseOrders.find((p) => p.id === activeAction)?.status ===
              "Draft" ? (
                <div className="flex items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline" className="shrink-0">
                          Actions
                          <ChevronDown
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("cancel-detail-purchase-order")
                          )
                        }
                        className="text-[#e24c4c] focus:text-[#e24c4c]"
                      >
                        Cancel
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button variant="saveSubmit"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("save-detail-purchase-order")
                      )
                    }
                    className="shrink-0"
                  >
                    Save
                  </Button>
                  <Button
                    variant="saveSubmit"
                    onClick={() => setConfirmAction("submit")}
                    className="shrink-0"
                  >
                    Submit
                  </Button>
                </div>
              ) : null
            ) : (
              <div className="flex items-center gap-2">
                {purchaseQueueSelectedCount > 0 && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline" className="shrink-0">
                          Actions
                          <ChevronDown
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("cancel-purchase-queue-items")
                          )
                        }
                        className="text-[#e24c4c] focus:text-[#e24c4c]"
                      >
                        Cancel
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                {searchParams.get("tab") !== "orders" && (
                  <Button
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent("open-new-purchase-order"))
                    }
                    className="shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    New Purchase Order
                  </Button>
                )}
              </div>
            )
          )}

          {activeNav === "buying" && activeSub === "grn" && (
            activeAction === "new" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => router.push("/dashboard/buying/grn")}
                  className="shrink-0"
                >
                  Cancel
                </Button>
                <Button variant="saveSubmit"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("save-grn"))
                  }
                  className="shrink-0"
                >
                  Save
                </Button>
                <Button
                  variant="saveSubmit"
                  onClick={() => setConfirmAction("submit")}
                  className="shrink-0"
                >
                  Submit
                </Button>
              </div>
            ) : activeAction ? (
              (() => {
                const currentGrn = grns.find((g) => g.id === activeAction);
                if (!currentGrn || currentGrn.status !== "Draft") {
                  return null;
                }
                return (
                  <div className="flex items-center gap-2">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button variant="outline" className="shrink-0">
                            Actions
                            <ChevronDown
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </Button>
                        }
                      />
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            window.dispatchEvent(new CustomEvent("cancel-grn"))
                          }
                          className="text-[#e24c4c] focus:text-[#e24c4c]"
                        >
                          Cancel
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button variant="saveSubmit"
                      onClick={() =>
                        window.dispatchEvent(new CustomEvent("save-grn"))
                      }
                      className="shrink-0"
                    >
                      Save
                    </Button>
                    <Button
                      variant="saveSubmit"
                      onClick={() => setConfirmAction("submit")}
                      className="shrink-0"
                    >
                      Submit
                    </Button>
                  </div>
                );
              })()
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/buying/grn/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New GRN
              </Button>
            )
          )}

          {activeNav === "buying" && activeSub === "supplier" && (
            activeAction ? (
              <Button variant="saveSubmit"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("save-supplier"))
                }
                className="shrink-0"
              >
                Save
              </Button>
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/buying/supplier/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Supplier
              </Button>
            )
          )}

          {activeNav === "buying" && activeSub === "purchase-list" && searchParams.get("tab") !== "list" && (
            <div className="flex items-center gap-2">
              <Button variant="saveSubmit"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent("save-sales-order"));
                }}
                className="shrink-0"
              >
                Save
              </Button>
              <Button
                variant="saveSubmit"
                onClick={() => {
                  if (purchaseListSelectedCount === 0) {
                    toast.error("Select at least one item before submitting.");
                    return;
                  }
                  setConfirmAction("submit");
                }}
                className="shrink-0"
              >
                Submit
              </Button>
            </div>
          )}

          {activeNav === "crm" && activeSub === "enquiry" && (
            activeAction ? (
              currentEnquiry && currentEnquiry.status !== "Draft" ? null : (
                <div className="flex items-center gap-2">
                  <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="outline" className="shrink-0">
                        Actions
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent
                    align="end"
                    className="border-border/60 bg-background/85 backdrop-blur-xl"
                  >
                    <DropdownMenuItem
                      onClick={() => setConfirmAction("cancel")}
                      className="text-[#e24c4c] focus:text-[#e24c4c]"
                    >
                      Cancel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordPaymentPending?: boolean;
                          }
                        ).__openRecordPaymentPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Payment
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openMaterialReturnPending?: boolean;
                          }
                        ).__openMaterialReturnPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-material-return")
                        );
                      }}
                    >
                      Record Return
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordExpensePending?: boolean;
                          }
                        ).__openRecordExpensePending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Expenses
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setConfirmAction("lost")}
                      className="text-destructive focus:text-destructive"
                    >
                      Lost
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {(!currentEnquiry || isFormDirty) && (
                  <Button variant="saveSubmit"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("save-new-enquiry")
                      )
                    }
                    className="shrink-0"
                  >
                    Save
                  </Button>
                )}
                <Button variant="saveSubmit"
                  onClick={() => setConfirmAction("submit")}
                  className="shrink-0"
                >
                  Submit
                </Button>
              </div>
              )
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/crm/enquiry/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Enquiry
              </Button>
            )
          )}

          {activeNav === "selling" && activeSub === "sales-quotation" && (
            activeAction ? (
              currentQuotation?.status === "Submitted" ? null : (
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="outline" className="shrink-0">
                        Actions
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent
                    align="end"
                    className="border-border/60 bg-background/85 backdrop-blur-xl"
                  >
                    <DropdownMenuItem
                      onClick={() =>
                        router.push("/dashboard/selling/sales-quotation")
                      }
                      className="text-[#e24c4c] focus:text-[#e24c4c]"
                    >
                      Cancel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordPaymentPending?: boolean;
                          }
                        ).__openRecordPaymentPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Payment
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openMaterialReturnPending?: boolean;
                          }
                        ).__openMaterialReturnPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-material-return")
                        );
                      }}
                    >
                      Record Return
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordExpensePending?: boolean;
                          }
                        ).__openRecordExpensePending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Expenses
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setConfirmAction("lost")}
                      className="text-destructive focus:text-destructive"
                    >
                      Lost
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button variant="saveSubmit"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("save-quotation"))
                  }
                  className="shrink-0"
                >
                  Save
                </Button>
                <Button variant="saveSubmit"
                  onClick={() => setConfirmAction("submit")}
                  className="shrink-0"
                >
                  Submit
                </Button>
              </div>
              )
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/selling/quotation/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Quotation
              </Button>
            )
          )}

          {activeNav === "selling" && activeSub === "sales-order" && (
            activeAction ? (
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="outline" className="shrink-0">
                        Actions
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent
                    align="end"
                    className="border-border/60 bg-background/85 backdrop-blur-xl"
                  >
                    {approvedOrderId !== activeAction && (activeAction === "new"
                      ? newSalesOrderStatus === "Confirmed"
                      : salesOrders.some((order) => order.id === activeAction && order.status === "Confirmed")) && (
                      <DropdownMenuItem
                        onClick={() => setApprovedOrderId(activeAction)}
                      >
                        Request Edit Access
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onClick={() =>
                        router.push("/dashboard/selling/sales-order")
                      }
                      className="text-[#e24c4c] focus:text-[#e24c4c]"
                    >
                      Cancel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordPaymentPending?: boolean;
                          }
                        ).__openRecordPaymentPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Payment
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openMaterialReturnPending?: boolean;
                          }
                        ).__openMaterialReturnPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-material-return")
                        );
                      }}
                    >
                      Record Return
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordExpensePending?: boolean;
                          }
                        ).__openRecordExpensePending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Expenses
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setConfirmAction("lost")}
                      className="text-destructive focus:text-destructive"
                    >
                      Lost
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {((activeAction === "new" && newSalesOrderStatus === "Draft") ||
                  salesOrders.some((order) => order.id === activeAction && order.status === "Draft")) && (
                  <Button
                    variant="outline"
                    onClick={() => window.dispatchEvent(new CustomEvent("confirm-sales-order"))}
                    className="shrink-0"
                  >
                    Confirm
                  </Button>
                )}
                <Button variant="saveSubmit"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("save-sales-order"))
                  }
                  className="shrink-0"
                >
                  Save
                </Button>
                {activeAction === "new" && newSalesOrderStatus === "Confirmed" && (
                  <Button variant="saveSubmit"
                    onClick={() => window.dispatchEvent(new CustomEvent("submit-new-sales-order"))}
                    className="shrink-0"
                  >
                    Submit
                  </Button>
                )}
                {salesOrders.some(
                  (order) =>
                    order.id === activeAction &&
                    (order.status === "Confirmed" ||
                      (order.status === "Submitted" && order.items.some((item) =>
                        item.qty > finalOrders
                          .filter((finalOrder) => finalOrder.salesOrderId === order.id)
                          .flatMap((finalOrder) => finalOrder.items ?? [])
                          .reduce((qty, line) => qty + (line.itemId === item.itemId ? line.qty : 0), 0)
                      )))
                ) && (
                  <Button
                    variant="saveSubmit"
                    disabled={billingSelectionOrderId === activeAction}
                    onClick={() => window.dispatchEvent(new CustomEvent("submit-sales-order"))}
                    className="shrink-0"
                  >
                    Express Bill
                  </Button>
                )}
              </div>
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/selling/sales-order/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Sales Order
              </Button>
            )
          )}

          {activeNav === "selling" && activeSub === "final-order" && (
            activeAction ? (
              <div className="flex items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button variant="outline" className="shrink-0">
                        Actions
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() =>
                        router.push("/dashboard/selling/final-order")
                      }
                      className="text-[#e24c4c] focus:text-[#e24c4c]"
                    >
                      Cancel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordPaymentPending?: boolean;
                          }
                        ).__openRecordPaymentPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Payment
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openMaterialReturnPending?: boolean;
                          }
                        ).__openMaterialReturnPending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-material-return")
                        );
                      }}
                    >
                      Record Return
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        (
                          window as unknown as {
                            __openRecordExpensePending?: boolean;
                          }
                        ).__openRecordExpensePending = true;
                        window.dispatchEvent(
                          new CustomEvent("open-record-payment")
                        );
                      }}
                    >
                      Record Expenses
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => setConfirmAction("lost")}
                      className="text-destructive focus:text-destructive"
                    >
                      Lost
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button variant="saveSubmit"
                  onClick={() => {
                    if (activeAction === "new") {
                      window.dispatchEvent(new CustomEvent("save-new-final-order"));
                    } else {
                      router.push("/dashboard/selling/final-order");
                    }
                  }}
                  className="shrink-0"
                >
                  Save
                </Button>
                {finalOrders.find((f) => f.id === activeAction)?.status === "Draft" && (
                  <Button
                    variant="saveSubmit"
                    onClick={() => {
                      const fo = finalOrders.find((f) => f.id === activeAction);
                      if (
                        !fo ||
                        !fo.partyName?.trim() ||
                        !fo.salesExecutive?.trim()
                      ) {
                        toast.error(
                          "Please fill all mandatory Details fields before submitting."
                        );
                        return;
                      }
                      if (!fo.tallyInvoiceId?.trim()) {
                        toast.error(
                          "Please tag a Tally Invoice Number in Tally Mapper before submitting."
                        );
                        return;
                      }
                      setConfirmAction("submit");
                    }}
                    className="shrink-0"
                  >
                    Submit
                  </Button>
                )}
              </div>
            ) : (
              <Button
                onClick={() =>
                  router.push(newDraftHref("/dashboard/selling/final-order/new"))
                }
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Final Order
              </Button>
            )
          )}

          {activeNav === "crm" && activeSub === "lead" && (
            activeAction === "new" ? (
              <Button variant="saveSubmit"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("save-new-lead"))
                }
                className="shrink-0"
              >
                Save
              </Button>
            ) : activeAction ? (
              <div className="flex items-center gap-2">
                {leads.find((lead) => lead.id === activeAction)?.status !==
                  "Converted" && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline" className="shrink-0">
                          Actions
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="border-border/60 bg-background/85 backdrop-blur-xl">
                      <DropdownMenuItem
                        onClick={() => {
                          const searchParams = new URLSearchParams(window.location.search);
                          const enquiryReturn = searchParams.get("enquiryReturn");
                          const quotationReturn = searchParams.get("quotationReturn");
                          const returnParams = [
                            enquiryReturn && `&enquiryReturn=${encodeURIComponent(enquiryReturn)}`,
                            quotationReturn && `&quotationReturn=${encodeURIComponent(quotationReturn)}`,
                          ].filter(Boolean).join("");
                          router.push(
                            newDraftHref(`/dashboard/selling/customer/new?leadId=${encodeURIComponent(activeAction)}${returnParams}`)
                          );
                        }}
                      >
                        Convert to Customer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Button variant="saveSubmit"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent("save-new-lead"))
                  }
                  className="shrink-0"
                >
                  Save
                </Button>
              </div>
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/crm/lead/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Lead
              </Button>
            )
          )}

          {activeNav === "selling" && activeSub === "customer" && (
            activeAction ? (
              <Button variant="saveSubmit"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("save-new-customer"))
                }
                className="shrink-0"
              >
                Save
              </Button>
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/selling/customer/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Customer
              </Button>
            )
          )}

          {activeNav === "stock" && activeSub === "facility" && activeAction && (
            <Button variant="saveSubmit"
              onClick={() =>
                window.dispatchEvent(new CustomEvent("save-facility"))
              }
              className="shrink-0"
            >
              Save
            </Button>
          )}

          {activeNav === "stock" && activeSub === "mock-items" && (
            activeAction ? (
              activeAction === "new" ? (
                <Button variant="saveSubmit"
                  onClick={() => window.dispatchEvent(new CustomEvent("save-new-item"))}
                  className="shrink-0"
                >
                  Save
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button variant="outline" className="shrink-0">
                          Actions
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="border-border/60 bg-background/85 backdrop-blur-xl">
                      <DropdownMenuItem
                        onClick={() => {
                          const searchParams = new URLSearchParams(window.location.search);
                          const enquiryReturn = searchParams.get("enquiryReturn");
                          const quotationReturn = searchParams.get("quotationReturn");
                          const returnParams = [
                            enquiryReturn && `&enquiryReturn=${encodeURIComponent(enquiryReturn)}`,
                            quotationReturn && `&quotationReturn=${encodeURIComponent(quotationReturn)}`,
                          ].filter(Boolean).join("");
                          router.push(
                            newDraftHref(`/dashboard/stock/item/new?fromMockItem=${encodeURIComponent(activeAction)}${returnParams}`)
                          );
                        }}
                      >
                        Convert to Item
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Button variant="saveSubmit"
                    onClick={() => window.dispatchEvent(new CustomEvent("save-new-item"))}
                    className="shrink-0"
                  >
                    Save
                  </Button>
                </div>
              )
            ) : (
              <Button
                onClick={() => router.push(newDraftHref("/dashboard/stock/mock-items/new"))}
                className="shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Mock Item
              </Button>
            )
          )}

          {activeNav === "stock" && activeSub === "item" && (
            activeAction ? (
              <Button variant="saveSubmit"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("save-new-item"))
                }
                className="shrink-0"
              >
                Save
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent("open-price-list-drawer")
                    )
                  }
                  className="shrink-0"
                >
                  Price List
                </Button>
                <Button
                  onClick={() => router.push(newDraftHref("/dashboard/stock/item/new"))}
                  className="shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New Item
                </Button>
              </div>
            )
          )}

          {activeNav === "stock" && activeSub === "inventory" &&
            (searchParams.get("tab") === "adjustments" || adjustmentId) && (
              adjustmentId ? (
                <div className="flex items-center gap-2">
                  <Button nativeButton={false} variant="outline" render={<Link href="/dashboard/stock/inventory?tab=adjustments" />}>
                    {adjustmentEditable ? "Cancel" : "Close"}
                  </Button>
                  {hydrated && adjustmentEditable && (
                    <>
                      <Button variant="saveSubmit" onClick={() => window.dispatchEvent(new Event("save-stock-adjustment"))}>
                        Save
                      </Button>
                      <Button variant="saveSubmit" onClick={() => window.dispatchEvent(new Event("confirm-stock-adjustment"))}>
                        Submit
                      </Button>
                    </>
                  )}
                </div>
              ) : (
                <Button
                  nativeButton={false}
                  render={<Link href="/dashboard/stock/inventory?tab=adjustments&adjustment=new" onNavigate={(event) => {
                    event.preventDefault();
                    router.push(newDraftHref("/dashboard/stock/inventory?tab=adjustments&adjustment=new"));
                  }} />}
                  className="shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New Adjustment
                </Button>
              )
          )}
          {activeNav === "overview" && activeSub === "budget-allocation" && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {activeAction === "new" ? (
                <>
                  <Button nativeButton={false} variant="outline" render={<Link href="/dashboard/overview/budget-allocation" />}>
                    Cancel
                  </Button>
                  <Button variant="saveSubmit" type="submit" form="new-budget-form" disabled={!hydrated}>Save</Button>
                </>
              ) : (
                <>
                  <Button nativeButton={false} variant="outline" render={<Link href="/dashboard/overview/budget-allocation/new" onNavigate={(event) => {
                    event.preventDefault();
                    router.push(newDraftHref("/dashboard/overview/budget-allocation/new"));
                  }} />}>
                    <Plus aria-hidden="true" /> New Budget
                  </Button>
                  <Button
                    disabled={!hydrated || !budgetAllocations.some((budget) =>
                      budget.status === "Active" && BUDGET_USERS.some((user) => user.id === budget.budgetUserId)
                    )}
                    onClick={() => window.dispatchEvent(new Event("open-user-budget-expense"))}
                  >
                    Record Expense
                  </Button>
                </>
              )}
            </div>
          )}
        </header>

        <div className="flex min-h-0 flex-1">
        {/* Left Vertical Icons */}
        <aside className="relative z-20 flex w-16 shrink-0 flex-col items-center pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-6">
          <div className="flex flex-col items-center gap-6">
            {/* Top: Search & Notifications */}
            <div className="flex flex-col items-center gap-1.5 rounded-full border border-border/60 bg-background/35 p-1.5 backdrop-blur-md">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Search"
                      onClick={() => setSearchOpen(true)}
                      className="rounded-full text-foreground/90 dark:text-white/90 hover:bg-foreground/5 dark:hover:bg-white/10 hover:text-foreground dark:hover:text-white"
                    >
                      <Search className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  }
                />
                <TooltipContent side="right">Search</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Notifications"
                      onClick={() => {
                        setOpenSubNav(null);
                        setNotificationsOpen(true);
                      }}
                      className={`relative rounded-full hover:bg-foreground/5 dark:hover:bg-white/10 hover:text-foreground dark:hover:text-white ${
                        activeNav === "notifications"
                          ? "bg-foreground/10 dark:bg-white/15 text-foreground dark:text-white"
                          : "text-foreground/90 dark:text-white/90"
                      }`}
                    >
                      <Bell
                        className={`h-5 w-5 ${
                          unreadCount > 0
                            ? "animate-bell-ring text-[#C2410C] dark:text-[#FFD39A]"
                            : ""
                        }`}
                        aria-hidden="true"
                      />
                    </Button>
                  }
                />
                <TooltipContent side="right">Notifications</TooltipContent>
              </Tooltip>
            </div>

            {/* Main modules */}
            <nav
              aria-label="Main navigation"
              className="flex flex-col items-center gap-1.5 rounded-full border border-border/60 bg-background/35 p-1.5 backdrop-blur-md"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = openSubNav
                  ? openSubNav === item.id
                  : activeNav === item.id;
                const itemSubOptions = subNavMap[item.id];
                const isSubOpen =
                  openSubNav === item.id && Boolean(itemSubOptions);

                return (
                  <div key={item.id} className="relative">
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={item.label}
                            aria-current={isActive ? "page" : undefined}
                            onClick={() => {
                              if (itemSubOptions) {
                                setOpenSubNav((prev) =>
                                  prev === item.id ? null : item.id
                                );
                              } else {
                                setOpenSubNav(null);
                              }
                            }}
                            className={
                              isActive
                                ? "rounded-full bg-foreground/10 dark:bg-white/15 text-foreground dark:text-white hover:bg-foreground/15 dark:hover:bg-white/20 hover:text-foreground dark:hover:text-white"
                                : "rounded-full text-foreground/90 dark:text-white/90 hover:bg-foreground/5 dark:hover:bg-white/10 hover:text-foreground dark:hover:text-white"
                            }
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </Button>
                        }
                      />
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>

                    {itemSubOptions && (
                      <nav
                        aria-label={`${item.label} options`}
                        aria-hidden={!isSubOpen}
                        className={`absolute left-14 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-0.5 whitespace-nowrap transition-all duration-300 ease-in-out ${
                          isSubOpen
                            ? "pointer-events-auto translate-x-0 opacity-100"
                            : "pointer-events-none -translate-x-2 opacity-0"
                        }`}
                      >
                        {itemSubOptions.map((option) => {
                          const isSelected =
                            activeNav === item.id && activeSub === option.id;
                          return (
                            <Button
                              key={option.id}
                              variant="ghost"
                              size="sm"
                              tabIndex={isSubOpen ? 0 : -1}
                              onClick={() => {
                                setOpenSubNav(null);
                                router.push(`/dashboard/${item.id}/${option.id}`);
                              }}
                              className={
                                isSelected
                                  ? "justify-start rounded-full bg-foreground/10 font-medium text-foreground hover:bg-foreground/15 hover:text-foreground dark:bg-transparent dark:text-white dark:hover:bg-transparent dark:hover:text-white"
                                  : "justify-start rounded-full bg-transparent text-foreground/60 hover:bg-foreground/10 hover:text-foreground dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
                              }
                            >
                              {option.label}
                            </Button>
                          );
                        })}
                      </nav>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          {/* Bottom: User Avatar */}
          <div className="relative mt-auto">
            <Tooltip>
              <TooltipTrigger
                aria-label="User profile"
                onClick={() =>
                  setOpenSubNav((prev) =>
                    prev === "profile" ? null : "profile"
                  )
                }
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Avatar className="h-9 w-9 border border-border">
                  <AvatarFallback className="bg-primary text-xs font-medium text-primary-foreground">
                    DM
                  </AvatarFallback>
                </Avatar>
              </TooltipTrigger>
              <TooltipContent side="right">demo</TooltipContent>
            </Tooltip>

            <nav
              aria-label="Profile options"
              aria-hidden={openSubNav !== "profile"}
              className={`absolute bottom-0 left-14 z-30 flex flex-col gap-0.5 whitespace-nowrap transition-all duration-300 ease-in-out ${
                openSubNav === "profile"
                  ? "pointer-events-auto translate-x-0 opacity-100"
                  : "pointer-events-none -translate-x-2 opacity-0"
              }`}
            >
              {profileOptions.map((option) => (
                <Button
                  key={option.id}
                  variant="ghost"
                  size="sm"
                  tabIndex={openSubNav === "profile" ? 0 : -1}
                  onClick={() => {
                    if (option.id === "theme") {
                      setTheme(resolvedTheme === "dark" ? "light" : "dark");
                      setOpenSubNav(null);
                      return;
                    }
                    setOpenSubNav(null);
                    if (option.id === "logout") {
                      router.push("/");
                    }
                  }}
                  className="justify-start gap-1.5 bg-transparent text-foreground/60 dark:text-white/60 hover:bg-transparent hover:text-foreground dark:hover:text-white"
                >
                  {option.id === "theme" ? (
                    <>
                      {/* Avoid SSR/client theme icon mismatch before next-themes hydrates */}
                      {!mounted ? (
                        <span className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : resolvedTheme === "dark" ? (
                        <Sun className="h-3.5 w-3.5" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" />
                      )}
                      {option.label}
                    </>
                  ) : (
                    option.label
                  )}
                </Button>
              ))}
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main
          className={`relative z-10 min-w-0 flex-1 overflow-y-auto pb-8 pr-6 pt-6 transition-all duration-300 ease-in-out sm:pr-8 ${
            openSubNav ? "pl-40 sm:pl-44" : "pl-6 sm:pl-8"
          }`}
          style={{
            maskImage:
              "linear-gradient(to bottom, transparent 0px, black 24px, black 100%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent 0px, black 24px, black 100%)",
          }}
        >
          <SalesOrderEditContext.Provider value={{ approvedOrderId, setApprovedOrderId, setBillingSelectionOrderId }}>
            {children}
          </SalesOrderEditContext.Provider>
        </main>
        </div>

        {/* Confirmation Modal for Submit / Cancel / Lost */}
        <Dialog
          open={confirmAction !== null}
          onOpenChange={(open) => {
            if (!open) {
              setConfirmAction(null);
              setLostReason("");
              setLostOtherReason("");
            }
          }}
        >
          <DialogContent className="max-w-md border-border/60 bg-background/85 backdrop-blur-xl">
            <DialogHeader>
              <DialogTitle>
                {confirmAction === "submit"
                  ? activeSub === "sales-order"
                    ? "Express Bill Sales Order"
                    : activeSub === "sales-quotation"
                      ? "Submit Quotation"
                    : activeSub === "final-order"
                      ? "Submit Final Order"
                      : activeSub === "purchase-order"
                        ? "Submit Purchase Order"
                        : activeSub === "purchase-list"
                          ? "Submit Purchase List"
                          : activeSub === "grn"
                            ? "Submit GRN"
                            : "Submit Enquiry"
                  : confirmAction === "cancel"
                    ? activeSub === "grn"
                      ? "Cancel GRN"
                      : "Cancel Enquiry"
                    : "Mark as Lost"}
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              {confirmAction === "submit"
                ? activeSub === "sales-order"
                  ? "This creates one draft Final Order for all unbilled Sales Order quantities. It uses eligible DC and Sample quantities first, then issues the balance from available stock. Tagged accessories on non-stock lines are deducted from inventory. Continue?"
                    : activeSub === "sales-quotation"
                      ? "Are you sure you want to submit this Quotation?"
                  : activeSub === "final-order"
                    ? "Are you sure you want to submit this Final Order?"
                    : activeSub === "purchase-order"
                      ? "Once submitted, a Purchase Order cannot be cancelled. Are you sure you want to submit?"
                      : activeSub === "purchase-list"
                        ? "Submitting will move the selected items to the Submitted Purchase List and Purchase Queue. Are you sure you want to continue?"
                        : activeSub === "grn"
                          ? grnSubmitSummary.excludedItems > 0
                            ? `${grnSubmitSummary.matchedItems} item(s) (${grnSubmitSummary.inwardQty} units) will be inwarded to Warehouse and Store inventory, and ${grnSubmitSummary.excludedItems} unmatched item(s) (${grnSubmitSummary.excludedQty} units) will be excluded. Once submitted, a GRN cannot be cancelled. Continue?`
                            : `${grnSubmitSummary.matchedItems} item(s) (${grnSubmitSummary.inwardQty} units) will be inwarded to Warehouse and Store inventory. Once submitted, a GRN cannot be cancelled. Continue?`
                          : "Submitting this will create a Sales Quotation. Are you sure you want to continue?"
                : confirmAction === "cancel"
                  ? activeSub === "grn"
                    ? "Cancelling a submitted GRN will reverse the original stock inward from Warehouse and Store inventory. Are you sure you want to continue?"
                    : "Are you sure you want to cancel this document?"
                  : "Please select a reason code before marking as Lost."}
            </p>
            {confirmAction === "lost" && (
              <div className="space-y-3 pt-1">
                <Select
                  value={lostReason}
                  onValueChange={(v) => {
                    if (v) setLostReason(v);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select reason code..." />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectItem value="Price">Price</SelectItem>
                    <SelectItem value="Delivery Time">Delivery Time</SelectItem>
                    <SelectItem value="Product Unavailability">
                      Product Unavailability
                    </SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
                {lostReason === "Other" && (
                  <Input
                    placeholder="Please mention the reason..."
                    value={lostOtherReason}
                    onChange={(e) => setLostOtherReason(e.target.value)}
                    className="text-sm"
                  />
                )}
              </div>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setConfirmAction(null);
                  setLostReason("");
                  setLostOtherReason("");
                }}
              >
                Go Back
              </Button>
              <Button
                type="button"
                variant={confirmAction === "submit" ? "saveSubmit" : "destructive"}
                disabled={
                  confirmAction === "lost" &&
                  (!lostReason ||
                    (lostReason === "Other" && !lostOtherReason.trim()))
                }
                onClick={() => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  setLostReason("");
                  setLostOtherReason("");
                  if (action === "submit") {
                    if (activeSub === "sales-quotation") {
                      window.dispatchEvent(
                        new CustomEvent("submit-quotation")
                      );
                    } else if (activeSub === "sales-order") {
                      window.dispatchEvent(
                        new CustomEvent("submit-sales-order")
                      );
                    } else if (activeSub === "final-order") {
                      if (activeAction && activeAction !== "new") {
                        submitFinalOrder(activeAction);
                      }
                    } else if (activeSub === "purchase-order") {
                      window.dispatchEvent(
                        new CustomEvent(
                          activeAction === "new"
                            ? "submit-create-purchase-order"
                            : "submit-detail-purchase-order"
                        )
                      );
                    } else if (activeSub === "purchase-list") {
                      window.dispatchEvent(
                        new CustomEvent("save-sales-order")
                      );
                      window.dispatchEvent(
                        new CustomEvent("submit-purchase-list")
                      );
                    } else if (activeSub === "grn") {
                      window.dispatchEvent(new CustomEvent("submit-grn"));
                    } else {
                      window.dispatchEvent(new CustomEvent("submit-enquiry"));
                    }
                  } else if (action === "cancel" || action === "lost") {
                    if (currentEnquiry?.status === "Draft") {
                      const status = action === "cancel" ? "Cancelled" : "Lost";
                      saveEnquiry({
                        ...currentEnquiry,
                        status,
                        lostReason: action === "lost"
                          ? (lostReason === "Other" ? lostOtherReason.trim() : lostReason)
                          : undefined,
                      }, currentEnquiry.id);
                      setIsFormDirty(false);
                      toast.success(`Enquiry ${currentEnquiry.id} marked ${status.toLowerCase()}.`);
                    } else if (activeSub === "enquiry" && action === "lost") {
                      toast.error("Save the enquiry before marking it as lost.");
                    } else if (action === "cancel" && activeSub === "grn") {
                      window.dispatchEvent(new CustomEvent("cancel-grn"));
                    } else if (activeSubItem) {
                      router.push(`/dashboard/${activeNav}/${activeSubItem.id}`);
                    }
                  }
                }}
              >
                {confirmAction === "submit"
                  ? "Submit"
                  : confirmAction === "cancel"
                    ? "Yes, Cancel"
                    : "Mark as Lost"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* ERPNext-style Global Search (Awesomebar) */}
        <CommandDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          className="top-6 translate-y-0 border-border/60 !bg-background/35 backdrop-blur-xl sm:top-8 sm:max-w-2xl"
        >
          <Command className="bg-transparent">
            <CommandInput placeholder="Search pages..." />
            <CommandList>
              <CommandEmpty>No pages found.</CommandEmpty>

              <CommandGroup heading="Pages">
                {navItems.flatMap((nav) =>
                  (subNavMap[nav.id] ?? []).map((sub) => (
                    <CommandItem
                      key={`${nav.id}-${sub.id}`}
                      value={`${nav.label} ${sub.label}`}
                      onSelect={() => {
                        setSearchOpen(false);
                        router.push(`/dashboard/${nav.id}/${sub.id}`);
                      }}
                    >
                      {nav.label} / {sub.label}
                    </CommandItem>
                  ))
                )}
              </CommandGroup>
            </CommandList>
          </Command>
        </CommandDialog>
        {/* Notifications Modal */}
        <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
          <DialogContent className="top-6 max-h-[80dvh] translate-y-0 overflow-y-auto border-border/60 !bg-background/35 backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:top-8 sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Notifications</DialogTitle>
            </DialogHeader>
            <NotificationsList onNavigate={() => setNotificationsOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}

export default function DashboardLayout({
  children,
  masterCreate,
}: {
  children: React.ReactNode;
  masterCreate: React.ReactNode;
}) {
  return (
    <React.Suspense fallback={null}>
      <CrmStoreProvider>
        <EnquiryNavigationProvider>
          <DashboardShell>{children}</DashboardShell>
          {masterCreate}
        </EnquiryNavigationProvider>
      </CrmStoreProvider>
    </React.Suspense>
  );
}
