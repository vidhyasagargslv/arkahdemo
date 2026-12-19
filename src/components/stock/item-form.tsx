"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";

import {
  useReturnToEnquiry,
  useReturnToEnquiryConversion,
  useReturnToQuotationConversion,
  useReturnToQuotationMockItem,
} from "@/components/crm/enquiry-creation-navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useCrmStore } from "@/lib/crm-store";
import type { Item, MockItemStatus } from "@/lib/items-data";

const itemGroups = ["Product", "Accessories"] as const;

const uomOptions = ["PCS", "Meter"] as const;

const brandOptions = ["Philips", "Others"] as const;

const quickLinks = [
  { label: "Inventory", href: "/dashboard/stock/inventory" },
  { label: "Item List", href: "/dashboard/stock/item" },
] as const;

export function ItemForm({
  initialItem,
  prefillItem,
  mock = false,
  defaultItemGroup,
}: {
  initialItem?: Item;
  prefillItem?: Item;
  mock?: boolean;
  defaultItemGroup?: Item["itemGroup"];
}) {
  const router = useRouter();
  const returnToEnquiry = useReturnToEnquiry();
  const returnToEnquiryConversion = useReturnToEnquiryConversion();
  const returnToQuotationConversion = useReturnToQuotationConversion();
  const returnToQuotationMockItem = useReturnToQuotationMockItem();
  const { items, saveItem } = useCrmStore();
  const formRef = React.useRef<HTMLFormElement>(null);

  const originalItem = initialItem ?? prefillItem;
  const [maintainStock, setMaintainStock] = React.useState(originalItem?.maintainStock ?? true);
  const [hsnCode, setHsnCode] = React.useState(originalItem?.hsnCode ?? "");
  const [gstRate, setGstRate] = React.useState(String(originalItem?.gstRate ?? ""));
  const [itemName, setItemName] = React.useState(initialItem?.itemName ?? prefillItem?.itemName ?? "");
  const [itemCode, setItemCode] = React.useState(initialItem?.itemCode ?? prefillItem?.itemCode ?? "");
  const [brand, setBrand] = React.useState<NonNullable<Item["brand"]> | "">(
    initialItem?.brand ?? (prefillItem ? prefillItem.brand ?? "" : mock ? "" : "Philips")
  );
  const [itemGroup, setItemGroup] = React.useState<NonNullable<Item["itemGroup"]> | "">(
    initialItem?.itemGroup ?? (prefillItem ? prefillItem.itemGroup ?? "" : defaultItemGroup ?? (mock ? "" : "Product"))
  );
  const [uom, setUom] = React.useState<Item["uom"] | "">(
    initialItem?.uom ?? prefillItem?.uom ?? (mock ? "" : "PCS")
  );
  const [status, setStatus] = React.useState<MockItemStatus>(initialItem?.status ?? "Open");
  const [error, setError] = React.useState<string | null>(null);

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  React.useEffect(() => {
    const handleSave = () => formRef.current?.requestSubmit();
    window.addEventListener("save-new-item", handleSave);
    return () => window.removeEventListener("save-new-item", handleSave);
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = itemName.trim();
    const trimmedCode = itemCode.trim();

    if (!trimmedName) {
      setError("Item Name is required.");
      return;
    }

    const duplicateName = items.some(
      (i) =>
        i.id !== (initialItem?.id ?? prefillItem?.id) &&
        i.itemName.toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicateName) {
      setError("Item Name must be unique.");
      return;
    }

    if (maintainStock && !mock && !brand) {
      setError("Brand is required.");
      return;
    }

    if (maintainStock && !mock && !itemGroup) {
      setError("Group Classification is required.");
      return;
    }

    if (maintainStock && !uom) {
      setError("UOM is required.");
      return;
    }

    if (maintainStock && !mock && brand === "Philips" && !trimmedCode) {
      setError("Item Code is required when Brand is Philips.");
      return;
    }

    if (maintainStock && trimmedCode) {
      if (!/^\d{12}$/.test(trimmedCode)) {
        setError("Item Code must be exactly 12 digits.");
        return;
      }
      const duplicateCode = items.some(
        (i) => i.id !== (initialItem?.id ?? prefillItem?.id) && i.itemCode === trimmedCode
      );
      if (duplicateCode) {
        setError("Item Code must be unique.");
        return;
      }
    }

    const gstRateValue = Number(gstRate);
    if ((!mock || hsnCode.trim()) && !/^\d+$/.test(hsnCode.trim())) {
      setError("Enter an HSN Code using digits.");
      return;
    }
    if ((!mock || gstRate.trim()) && (!gstRate.trim() || !Number.isFinite(gstRateValue) || gstRateValue < 0 || gstRateValue > 100)) {
      setError("Enter a GST Rate between 0 and 100.");
      return;
    }

    const saved = saveItem(
      {
        itemName: trimmedName,
        maintainStock,
        hsnCode: hsnCode.trim() || undefined,
        gstRate: gstRate.trim() ? gstRateValue : undefined,
        itemCode: maintainStock ? trimmedCode : initialItem?.itemCode ?? "",
        brand: maintainStock ? brand || undefined : initialItem?.brand,
        itemGroup: maintainStock ? itemGroup || undefined : initialItem?.itemGroup,
        uom: (maintainStock ? uom : initialItem?.uom) || "PCS",
        ...(mock && { status }),
      },
      initialItem?.id,
      mock,
      !mock ? prefillItem?.id : undefined
    );

    if (!mock && prefillItem?.id.startsWith("MOCK-")) {
      saveItem(
        {
          itemName: prefillItem.itemName,
          itemCode: prefillItem.itemCode,
          brand: prefillItem.brand,
          itemGroup: prefillItem.itemGroup,
          uom: prefillItem.uom,
          status: "Converted",
          convertedToItemId: saved.id,
        },
        prefillItem.id,
        true
      );
    }

    toast.success(initialItem ? "Item updated" : "Item saved");
    if (
      !mock &&
      prefillItem?.id.startsWith("MOCK-") &&
      (returnToEnquiryConversion({
        type: "mock-item",
        mockItemId: prefillItem.id,
        itemId: saved.id,
      }) || returnToQuotationConversion({
        type: "mock-item",
        mockItemId: prefillItem.id,
        itemId: saved.id,
      }))
    ) return;
    if (
      mock &&
      (returnToEnquiry("mock-item", saved) ||
        returnToQuotationMockItem(saved))
    ) return;
    const listHref = mock ? "/dashboard/stock/mock-items" : "/dashboard/stock/item";
    router.push(initialItem ? listHref : `${listHref}/${saved.id}`);
  }

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onChange={markDirty}
        noValidate
        className="max-w-2xl space-y-5 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md"
      >
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Checkbox
          id="maintain-stock"
          checked={maintainStock}
          onCheckedChange={(checked) => {
            setMaintainStock(checked === true);
            setError(null);
            markDirty();
          }}
        />
        <Label htmlFor="maintain-stock">Maintain Stock</Label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="item-name">
            Item Name <span className="text-[#e24c4c]">*</span>
          </Label>
          <Input
            id="item-name"
            placeholder="Enter item name"
            required
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            className="border-border/60 !bg-background/35"
          />
        </div>

        {maintainStock && (
          <div className="space-y-2">
            <Label htmlFor="item-code">
              Item Code{" "}
              {!mock && brand === "Philips" && <span className="text-[#e24c4c]">*</span>}
            </Label>
            <Input
              id="item-code"
              type="text"
              inputMode="numeric"
              maxLength={12}
              placeholder="12-digit item code"
              required={!mock && brand === "Philips"}
              value={itemCode}
              onChange={(e) =>
                setItemCode(e.target.value.replace(/\D/g, "").slice(0, 12))
              }
              className="border-border/60 !bg-background/35 font-mono"
            />
          </div>
        )}
      </div>

      {maintainStock && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="item-brand">
              Brand {!mock && <span className="text-[#e24c4c]">*</span>}
            </Label>
            <SearchableSelect
              id="item-brand"
              value={brand}
              onValueChange={(val) => {
                setBrand(val as "Philips" | "Others");
                markDirty();
              }}
              placeholder="Select brand"
              searchPlaceholder="Search brand..."
              options={brandOptions.map((b) => ({ value: b, label: b }))}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="item-group">
              Group Classification {!mock && <span className="text-[#e24c4c]">*</span>}
            </Label>
            <SearchableSelect
              id="item-group"
              value={itemGroup}
              onValueChange={(val) => {
                setItemGroup(val as "Product" | "Accessories");
                markDirty();
              }}
              placeholder="Select classification"
              searchPlaceholder="Search group..."
              options={itemGroups.map((g) => ({ value: g, label: g }))}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="item-uom">
              UOM <span className="text-[#e24c4c]">*</span>
            </Label>
            <SearchableSelect
              id="item-uom"
              value={uom}
              onValueChange={(val) => {
                setUom(val as "PCS" | "Meter");
                markDirty();
              }}
              placeholder="Select UOM"
              searchPlaceholder="Search UOM..."
              options={uomOptions.map((u) => ({ value: u, label: u }))}
            />
          </div>
        </div>
      )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="item-hsn-code">
              HSN Code {!mock && <span className="text-[#e24c4c]">*</span>}
            </Label>
            <Input id="item-hsn-code" inputMode="numeric" placeholder="Enter HSN code"
              required={!mock} value={hsnCode} onChange={(event) => setHsnCode(event.target.value)}
              className="border-border/60 !bg-background/35 font-mono" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="item-gst-rate">
              GST Rate (%) {!mock && <span className="text-[#e24c4c]">*</span>}
            </Label>
            <Input id="item-gst-rate" type="number" min={0} max={100} step="any"
              placeholder="Enter GST rate" required={!mock} value={gstRate}
              onChange={(event) => setGstRate(event.target.value)}
              className="border-border/60 !bg-background/35" />
          </div>
        </div>
      {maintainStock && mock && initialItem && (
        <div className="space-y-2 sm:max-w-xs">
          <Label htmlFor="mock-item-status">Status</Label>
          <SearchableSelect
            id="mock-item-status"
            value={status}
            onValueChange={(value) => {
              setStatus(value as MockItemStatus);
              markDirty();
            }}
            options={[
              { value: "Open", label: "Open" },
              { value: "Closed", label: "Closed" },
              ...(initialItem.status === "Converted"
                ? [{ value: "Converted", label: "Converted" }]
                : []),
            ]}
          />
        </div>
      )}
      </form>

        <aside className="fixed right-6 top-20 z-20 hidden w-48 border-l border-white/30 pl-4 sm:right-8 sm:top-24 lg:block">
          <h2 className="mb-2 px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Links
          </h2>
          <nav aria-label="Quick links" className="flex flex-col gap-0.5">
            {quickLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                <span>{link.label}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </aside>
    </>
  );
}
