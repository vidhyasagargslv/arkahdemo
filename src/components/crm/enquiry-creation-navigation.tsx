"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";

import type { ExtractedDraftRow } from "@/components/crm/extracted-draft";
import type { EnquiryItemInput } from "@/lib/enquiries-data";
import type { Item } from "@/lib/items-data";
import type { Lead } from "@/lib/leads-data";

interface EnquiryDraft {
  partyValue: string;
  mobileNumber: string;
  partyType: string;
  salesExecutive: string;
  backupExecutive: string;
  requirements: string;
  reqItems: EnquiryItemInput[];
  attachments: File[];
  extractedRows: ExtractedDraftRow[];
  showDraft: boolean;
  activeTab: string;
  inputsCollapsed?: boolean;
}

type Creation = { type: "lead" } | { type: "mock-item"; rowId: string };

interface Handoff {
  workflow: "enquiry" | "quotation";
  token: string;
  source: string;
  creation:
    | Creation
    | { type: "enquiry-lead-convert"; leadId: string }
    | { type: "enquiry-mock-item-convert"; itemId: string }
    | { type: "quotation-mock-item-create"; rowId: string; accessory?: boolean }
    | { type: "quotation-lead-convert"; leadId: string }
    | { type: "quotation-mock-item-convert"; itemId: string };
  draft: unknown;
}

const EnquiryNavigationContext = createContext<RefObject<Handoff | null> | null>(null);

export function EnquiryNavigationProvider({ children }: { children: ReactNode }) {
  const handoff = useRef<Handoff | null>(null);
  return (
    <EnquiryNavigationContext.Provider value={handoff}>
      {children}
    </EnquiryNavigationContext.Provider>
  );
}

function useHandoff() {
  const handoff = useContext(EnquiryNavigationContext);
  if (!handoff) throw new Error("Enquiry navigation requires its dashboard provider.");
  return handoff;
}

function currentPage() {
  return window.location.pathname + window.location.search;
}

export function useEnquiryCreation(restore: (draft: EnquiryDraft) => void) {
  const handoff = useHandoff();
  const router = useRouter();

  useEffect(() => {
    const pending = handoff.current;
    if (pending?.workflow !== "enquiry" || pending.source !== currentPage()) return;
    handoff.current = null;
    restore(pending.draft as EnquiryDraft);
  }, [handoff, restore]);

  return (creation: Creation, draft: EnquiryDraft) => {
    const token = crypto.randomUUID();
    handoff.current = { workflow: "enquiry", token, source: currentPage(), creation, draft };
    const destination = creation.type === "lead"
      ? "/dashboard/crm/lead/new"
      : "/dashboard/stock/mock-items/new";
    router.push(`${destination}?enquiryReturn=${token}`);
  };
}

export function useQuotationMockItemCreation<T>(restore: (draft: T) => void) {
  const handoff = useHandoff();
  const router = useRouter();

  useEffect(() => {
    const pending = handoff.current;
    if (pending?.workflow !== "quotation" || pending.source !== currentPage()) return;
    handoff.current = null;
    restore(pending.draft as T);
  }, [handoff, restore]);

  return (rowId: string, draft: T, accessory = false) => {
    const token = crypto.randomUUID();
    handoff.current = {
      workflow: "quotation",
      token,
      source: currentPage(),
      creation: { type: "quotation-mock-item-create", rowId, accessory },
      draft,
    };
    router.push(`/dashboard/stock/mock-items/new?quotationReturn=${token}${accessory ? "&accessory=1" : ""}`);
  };
}

export function useReturnToQuotationMockItem() {
  const handoff = useHandoff();
  const router = useRouter();

  return (item: Item) => {
    const pending = handoff.current;
    const token = new URLSearchParams(window.location.search).get("quotationReturn");
    if (
      pending?.workflow !== "quotation" ||
      pending.creation.type !== "quotation-mock-item-create" ||
      pending.token !== token
    ) {
      return false;
    }

    const { rowId, accessory } = pending.creation;
    const draft = pending.draft as { qtnItems?: { id: string; item: string; accessoryItemIds?: string[] }[] };
    draft.qtnItems = draft.qtnItems?.map((row) => {
      if (row.id !== rowId) return row;
      return accessory
        ? { ...row, accessoryItemIds: [...(row.accessoryItemIds ?? []), item.id] }
        : { ...row, item: item.id };
    });
    router.back();
    return true;
  };
}

export function useQuotationQuickLink<T>() {
  const handoff = useHandoff();
  const router = useRouter();

  return (target: { type: "lead" | "mock-item"; id: string }, draft: T) => {
    const token = crypto.randomUUID();
    const creation =
      target.type === "lead"
        ? ({ type: "quotation-lead-convert", leadId: target.id } as const)
        : ({ type: "quotation-mock-item-convert", itemId: target.id } as const);
    handoff.current = {
      workflow: "quotation",
      token,
      source: currentPage(),
      creation,
      draft,
    };
    const destination =
      target.type === "lead"
        ? `/dashboard/crm/lead/${target.id}`
        : `/dashboard/stock/mock-items/${target.id}`;
    router.push(`${destination}?quotationReturn=${token}`);
  };
}

export function useEnquiryQuickLink<T>() {
  const handoff = useHandoff();
  const router = useRouter();

  return (target: { type: "lead" | "mock-item"; id: string }, draft: T) => {
    const token = crypto.randomUUID();
    const creation = target.type === "lead"
      ? ({ type: "enquiry-lead-convert", leadId: target.id } as const)
      : ({ type: "enquiry-mock-item-convert", itemId: target.id } as const);
    handoff.current = {
      workflow: "enquiry",
      token,
      source: currentPage(),
      creation,
      draft,
    };
    const destination = target.type === "lead"
      ? `/dashboard/crm/lead/${target.id}`
      : `/dashboard/stock/mock-items/${target.id}`;
    router.push(`${destination}?enquiryReturn=${token}`);
  };
}

export function useReturnToEnquiryConversion() {
  const handoff = useHandoff();
  const router = useRouter();

  return (
    conversion:
      | { type: "lead"; customerId: string }
      | { type: "mock-item"; mockItemId: string; itemId: string }
  ) => {
    const pending = handoff.current;
    const token = new URLSearchParams(window.location.search).get("enquiryReturn");
    if (pending?.workflow !== "enquiry" || pending.token !== token) return false;

    const draft = pending.draft as EnquiryDraft;
    if (
      conversion.type === "lead" &&
      pending.creation.type === "enquiry-lead-convert"
    ) {
      draft.partyValue = `customer:${conversion.customerId}`;
    } else if (
      conversion.type === "mock-item" &&
      pending.creation.type === "enquiry-mock-item-convert"
    ) {
      draft.reqItems = draft.reqItems.map((row) =>
        row.item === conversion.mockItemId
          ? { ...row, item: conversion.itemId }
          : row
      );
    } else {
      return false;
    }

    router.replace(pending.source);
    return true;
  };
}

export function useReturnToQuotationConversion() {
  const handoff = useHandoff();
  const router = useRouter();

  return (
    conversion:
      | { type: "lead"; customerId: string }
      | { type: "mock-item"; mockItemId: string; itemId: string }
  ) => {
    const pending = handoff.current;
    const token = new URLSearchParams(window.location.search).get("quotationReturn");
    if (pending?.workflow !== "quotation" || pending.token !== token) {
      return false;
    }

    const draft = pending.draft as {
      partyValue?: string;
      qtnItems?: { id: string; item: string; accessoryItemIds?: string[]; accessoryQuantities?: Record<string, string> }[];
    };
    if (
      conversion.type === "lead" &&
      pending.creation.type === "quotation-lead-convert"
    ) {
      draft.partyValue = `customer:${conversion.customerId}`;
    } else if (
      conversion.type === "mock-item" &&
      pending.creation.type === "quotation-mock-item-convert"
    ) {
      const { mockItemId, itemId } = conversion;
      draft.qtnItems = draft.qtnItems?.map((row) => {
        const next = row.item === mockItemId ? { ...row, item: itemId } : row;
        if (!row.accessoryItemIds?.includes(mockItemId)) return next;

        const accessoryQuantities = { ...row.accessoryQuantities };
        const mockQuantity = accessoryQuantities[mockItemId] ?? "1";
        const alreadyTagged = row.accessoryItemIds.includes(itemId);
        accessoryQuantities[itemId] = alreadyTagged
          ? String(Number(accessoryQuantities[itemId] ?? "1") + Number(mockQuantity))
          : mockQuantity;
        delete accessoryQuantities[mockItemId];
        return {
          ...next,
          accessoryItemIds: [...new Set(row.accessoryItemIds.map((id) => id === mockItemId ? itemId : id))],
          accessoryQuantities,
        };
      });
    } else {
      return false;
    }

    const returnTo = pending.source;
    // The Quotation page consumes this handoff after restoring the updated draft.
    router.replace(returnTo);
    return true;
  };
}

export function useReturnToEnquiry() {
  const handoff = useHandoff();
  const router = useRouter();

  return (type: Creation["type"], record: Lead | Item) => {
    const pending = handoff.current;
    const token = new URLSearchParams(window.location.search).get("enquiryReturn");
    if (
      !pending ||
      pending.workflow !== "enquiry" ||
      pending.creation.type !== type ||
      pending.token !== token
    ) {
      return false;
    }

    if (pending.creation.type === "lead" && "tagExecutive" in record) {
      pending.draft = {
        ...(pending.draft as EnquiryDraft),
        partyValue: `lead:${record.id}`,
        mobileNumber: record.mobile,
        partyType: record.type,
        salesExecutive: record.tagExecutive,
        backupExecutive: record.backupExecutive ?? "",
      };
    } else if (pending.creation.type === "mock-item" && "itemName" in record) {
      const { rowId } = pending.creation;
      pending.draft = {
        ...(pending.draft as EnquiryDraft),
        reqItems: (pending.draft as EnquiryDraft).reqItems.map((row) =>
          row.id === rowId ? { ...row, item: record.id } : row
        ),
      };
    } else {
      return false;
    }

    router.back();
    return true;
  };
}
