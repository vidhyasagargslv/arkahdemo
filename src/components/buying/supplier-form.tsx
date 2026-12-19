"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore } from "@/lib/crm-store";
import type { Supplier } from "@/lib/suppliers-data";

export function SupplierForm({
  existingSupplier,
}: {
  existingSupplier?: Supplier;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { saveSupplier } = useCrmStore();
  const formRef = React.useRef<HTMLFormElement>(null);

  const initialDigits = existingSupplier
    ? existingSupplier.mobile
        .replace(/^\+91\s*/, "")
        .replace(/\D/g, "")
        .slice(0, 10)
    : "";

  const [name, setName] = React.useState(existingSupplier?.name ?? "");
  const [mobile, setMobile] = React.useState(initialDigits);
  const [address, setAddress] = React.useState(existingSupplier?.address ?? "");
  const entityType = existingSupplier?.entityType ?? "Company";
  const [registration, setRegistration] = React.useState<
    "registered" | "unregistered"
  >(
    existingSupplier?.type === "Registered" ? "registered" : "unregistered"
  );
  const [gstin, setGstin] = React.useState(existingSupplier?.gstin ?? "");
  const [billingAddress, setBillingAddress] = React.useState(
    existingSupplier?.billingAddress ?? ""
  );
  const [shippingAddress, setShippingAddress] = React.useState(
    existingSupplier?.shippingAddress ?? ""
  );
  const [error, setError] = React.useState<string | null>(null);

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  React.useEffect(() => {
    const handleSave = () => formRef.current?.requestSubmit();
    window.addEventListener("save-supplier", handleSave);
    return () => window.removeEventListener("save-supplier", handleSave);
  }, []);

  function handleMobileChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
    setMobile(digitsOnly);
    markDirty();
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Name is required.");
      return;
    }

    if (mobile.length !== 10) {
      setError("Mobile Number must be exactly 10 digits.");
      return;
    }

    if (registration === "registered" && gstin.trim().length !== 15) {
      setError("A valid 15-character GSTIN is required for Registered suppliers.");
      return;
    }

    const saved = saveSupplier(
      {
        name: name.trim(),
        mobile: `+91 ${mobile}`,
        entityType,
        address: address.trim(),
        type: registration === "registered" ? "Registered" : "Unregistered",
        gstin: registration === "registered" ? gstin.trim() : undefined,
        billingAddress:
          registration === "registered" ? billingAddress.trim() : undefined,
        shippingAddress:
          registration === "registered" ? shippingAddress.trim() : undefined,
      },
      existingSupplier?.id
    );

    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: false } })
    );
    toast.success(
      existingSupplier ? "Supplier updated" : "Supplier saved successfully"
    );
    const returnTo = searchParams.get("returnTo");
    if (!existingSupplier && returnTo && /^\/dashboard\/buying\/(?:purchase-order\/new|grn\/[\w-]+)(?:\?|$)/.test(returnTo)) {
      const returnUrl = new URL(returnTo, window.location.origin);
      returnUrl.searchParams.set("supplierId", saved.id);
      returnUrl.searchParams.set("supplierName", saved.name);
      router.replace(`${returnUrl.pathname}${returnUrl.search}`);
      return;
    }

    router.push(existingSupplier ? "/dashboard/buying/supplier" : `/dashboard/buying/supplier/${saved.id}`);
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="w-fit max-w-full space-y-6 rounded-lg border border-border/60 bg-background/35 p-6 backdrop-blur-md"
    >
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col items-start gap-6 lg:flex-row">
        <div className="w-full space-y-5 lg:w-[34rem] lg:shrink-0">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="supplier-name">
                Name <span className="text-[#e24c4c]">*</span>
              </Label>
              <Input
                id="supplier-name"
                placeholder="Enter name"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  markDirty();
                }}
                className="border-border/60 !bg-background/35"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier-mobile">
                Mobile Number <span className="text-[#e24c4c]">*</span>
              </Label>
              <div className="flex items-center">
                <span className="flex h-8 items-center rounded-l-lg border border-r-0 border-border/60 bg-background/35 px-2.5 text-sm text-muted-foreground">
                  +91
                </span>
                <Input
                  id="supplier-mobile"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  required
                  value={mobile}
                  onChange={(e) => handleMobileChange(e.target.value)}
                  className="rounded-l-none border-border/60 !bg-background/35"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier-address">Address</Label>
            <Textarea
              id="supplier-address"
              placeholder="Enter full address"
              rows={2}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                markDirty();
              }}
              className="border-border/60 !bg-background/35"
            />
          </div>

          <div className="space-y-2">
            <div className="space-y-2">
              <Label htmlFor="supplier-registration">Registration</Label>
              <Select
                value={registration}
                onValueChange={(val) => {
                  if (val) {
                    setRegistration(val as "registered" | "unregistered");
                    markDirty();
                  }
                }}
              >
                <SelectTrigger
                  id="supplier-registration"
                  className="w-full border-border/60 !bg-background/35"
                >
                  <SelectValue>
                    {registration === "registered"
                      ? "Registered"
                      : "Unregistered"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  alignItemWithTrigger={false}
                  sideOffset={4}
                  className="border-border/60 bg-background/80 backdrop-blur-xl"
                >
                  <SelectItem value="unregistered">Unregistered</SelectItem>
                  <SelectItem value="registered">Registered</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {registration === "registered" && (
          <div data-registration-details className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 duration-300 w-full space-y-5 border-t border-border/60 pt-5 lg:w-[24rem] lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <div className="space-y-2">
              <Label htmlFor="supplier-gstin">
                GSTIN <span className="text-[#e24c4c]">*</span>
              </Label>
              <Input
                id="supplier-gstin"
                placeholder="Enter 15-character GSTIN"
                maxLength={15}
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase());
                  markDirty();
                }}
                className="border-border/60 !bg-background/35 font-mono uppercase"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier-billing-address">Billing Address</Label>
              <Textarea
                id="supplier-billing-address"
                placeholder="Enter billing address"
                rows={2}
                value={billingAddress}
                onChange={(e) => {
                  setBillingAddress(e.target.value);
                  markDirty();
                }}
                className="border-border/60 !bg-background/35"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="supplier-shipping-address">
                Shipping Address
              </Label>
              <Textarea
                id="supplier-shipping-address"
                placeholder="Enter shipping address"
                rows={2}
                value={shippingAddress}
                onChange={(e) => {
                  setShippingAddress(e.target.value);
                  markDirty();
                }}
                className="border-border/60 !bg-background/35"
              />
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
