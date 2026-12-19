import { notFound } from "next/navigation";
import { Suspense } from "react";

import { SupplierPage } from "@/components/buying/supplier-page";
import { EnquiryPage } from "@/components/crm/enquiry-page";
import { LeadPage } from "@/components/crm/lead-page";
import { WorkflowKanban } from "@/components/crm/workflow-kanban";
import { CustomerPage } from "@/components/selling/customer-page";
import { QuotationPage } from "@/components/selling/quotation-page";
import { StoreLoading } from "@/components/shared/store-record-gate";
import { ItemPage } from "@/components/stock/item-page";
import { navItems, subNavMap } from "@/lib/navigation";

export default function SubModulePage({
  params,
}: {
  params: Promise<{ module: string; sub: string }>;
}) {
  return (
    <Suspense fallback={<StoreLoading />}>
      <SubModuleContent params={params} />
    </Suspense>
  );
}

async function SubModuleContent({
  params,
}: {
  params: Promise<{ module: string; sub: string }>;
}) {
  const { module: mod, sub } = await params;

  if (mod === "profile" && sub === "details") {
    return null;
  }

  const navItem = navItems.find((item) => item.id === mod);
  const subItem = subNavMap[mod]?.find((option) => option.id === sub);

  if (!navItem || !subItem) {
    notFound();
  }

  if (mod === "crm" && sub === "workflow") {
    return <WorkflowKanban />;
  }

  if (mod === "crm" && sub === "enquiry") {
    return <EnquiryPage />;
  }

  if (mod === "crm" && sub === "lead") {
    return <LeadPage />;
  }

  if (mod === "selling" && sub === "sales-quotation") {
    return <QuotationPage />;
  }

  if (mod === "selling" && sub === "customer") {
    return <CustomerPage />;
  }

  if (mod === "stock" && sub === "item") {
    return <ItemPage />;
  }

  if (mod === "buying" && sub === "supplier") {
    return <SupplierPage />;
  }

  return null;
}
