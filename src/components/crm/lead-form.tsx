"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useReturnToEnquiry } from "@/components/crm/enquiry-creation-navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { useCrmStore } from "@/lib/crm-store";
import type { Lead } from "@/lib/leads-data";

const executives = [
  "Vikram Desai",
  "Neha Kulkarni",
  "Siddharth Rao",
  "Ananya Sharma",
] as const;

export function LeadForm({
  initialLead,
}: {
  initialLead?: Lead;
}) {
  const router = useRouter();
  const returnToEnquiry = useReturnToEnquiry();
  const { saveLead } = useCrmStore();
  const formRef = React.useRef<HTMLFormElement>(null);

  const initialDigits = initialLead
    ? initialLead.mobile.replace(/^\+91\s*/, "").replace(/\D/g, "").slice(0, 10)
    : "";

  const [leadName, setLeadName] = React.useState(initialLead?.name ?? "");
  const [mobile, setMobile] = React.useState(initialDigits);
  const [entityType, setEntityType] = React.useState<string>(
    initialLead?.type?.toLowerCase() ?? ""
  );
  const [address, setAddress] = React.useState(initialLead?.address ?? "");
  const [taggedExecutive, setTaggedExecutive] = React.useState<string>(
    initialLead?.tagExecutive ?? ""
  );
  const [leadType, setLeadType] = React.useState<"registered" | "unregistered">(
    initialLead?.registrationType === "Registered"
      ? "registered"
      : "unregistered"
  );
  const [gstin, setGstin] = React.useState(initialLead?.gstin ?? "");
  const [billingAddress, setBillingAddress] = React.useState(
    initialLead?.billingAddress ?? ""
  );
  const [shippingAddress, setShippingAddress] = React.useState(
    initialLead?.shippingAddress ?? ""
  );
  const [error, setError] = React.useState<string | null>(null);

  const markDirty = React.useCallback(() => {
    window.dispatchEvent(
      new CustomEvent("form-dirty-change", { detail: { dirty: true } })
    );
  }, []);

  React.useEffect(() => {
    const handleSave = () => formRef.current?.requestSubmit();
    window.addEventListener("save-new-lead", handleSave);
    return () => window.removeEventListener("save-new-lead", handleSave);
  }, []);

  function handleMobileChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
    setMobile(digitsOnly);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!leadName.trim()) {
      setError("Name is required.");
      return;
    }

    if (mobile.length !== 10) {
      setError("Mobile Number must be exactly 10 digits.");
      return;
    }

    if (!entityType) {
      setError("Type is required.");
      return;
    }

    if (!taggedExecutive) {
      setError("Sales Executive is required.");
      return;
    }

    if (leadType === "registered" && !gstin.trim()) {
      setError("GSTIN is required for Registered leads.");
      return;
    }

    const saved = saveLead(
      {
        name: leadName.trim(),
        mobile: `+91 ${mobile}`,
        type: entityType === "company" ? "Company" : "Individual",
        tagExecutive: taggedExecutive || "Vikram Desai",
        address: address.trim(),
        registrationType:
          leadType === "registered" ? "Registered" : "Unregistered",
        gstin: leadType === "registered" ? gstin.trim() : undefined,
        billingAddress:
          leadType === "registered" ? billingAddress.trim() : undefined,
        shippingAddress:
          leadType === "registered" ? shippingAddress.trim() : undefined,
        status: initialLead?.status ?? "Open",
        customerId: initialLead?.customerId,
      },
      initialLead?.id
    );
    toast.success(initialLead ? "Lead updated" : "Lead saved");
    if (returnToEnquiry("lead", saved)) return;
    router.push(initialLead ? "/dashboard/crm/lead" : `/dashboard/crm/lead/${saved.id}`);
  }

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onChange={markDirty}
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
          {/* Left Column: Core Lead Details (fixed width, never shrinks) */}
          <div className="w-full space-y-5 lg:w-[34rem] lg:shrink-0">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="lead-name">
                  Name <span className="text-[#e24c4c]">*</span>
                </Label>
                <Input
                  id="lead-name"
                  placeholder="Enter name"
                  required
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  className="border-border/60 !bg-background/35"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="lead-mobile">
                  Mobile Number <span className="text-[#e24c4c]">*</span>
                </Label>
                <div className="flex items-center">
                  <span className="flex h-8 items-center rounded-l-lg border border-r-0 border-border/60 bg-background/35 px-2.5 text-sm text-muted-foreground">
                    +91
                  </span>
                  <Input
                    id="lead-mobile"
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="entity-type">
                  Type <span className="text-[#e24c4c]">*</span>
                </Label>
                <SearchableSelect
                  id="entity-type"
                  value={entityType}
                  onValueChange={(val) => {
                    setEntityType(val);
                    markDirty();
                  }}
                  placeholder="Select type"
                  searchPlaceholder="Search type..."
                  options={[
                    { value: "company", label: "Company" },
                    { value: "individual", label: "Individual" },
                  ]}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="tagged-executive">
                  Sales Executive <span className="text-[#e24c4c]">*</span>
                </Label>
                <SearchableSelect
                  id="tagged-executive"
                  value={taggedExecutive}
                  onValueChange={(val) => {
                    setTaggedExecutive(val);
                    markDirty();
                  }}
                  placeholder="Select executive"
                  searchPlaceholder="Search executive..."
                  options={executives.map((exec) => ({
                    value: exec,
                    label: exec,
                  }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="lead-address">Address</Label>
              <Textarea
                id="lead-address"
                placeholder="Enter full address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="border-border/60 !bg-background/35"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="lead-type">Registration</Label>
              <SearchableSelect
                id="lead-type"
                value={leadType}
                onValueChange={(val) => {
                  setLeadType(val as "registered" | "unregistered");
                  markDirty();
                }}
                searchPlaceholder="Search registration..."
                options={[
                  { value: "unregistered", label: "Unregistered" },
                  { value: "registered", label: "Registered" },
                ]}
              />
            </div>
          </div>

          {/* Right Column: Registered Details */}
          {leadType === "registered" && (
            <div data-registration-details className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 duration-300 w-full space-y-5 border-t border-border/60 pt-5 lg:w-[24rem] lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <Label htmlFor="lead-gstin">GSTIN</Label>
                <Input
                  id="lead-gstin"
                  placeholder="Enter 15-character GSTIN"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  className="border-border/60 !bg-background/35 font-mono uppercase"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="billing-address">Billing Address</Label>
                <Textarea
                  id="billing-address"
                  placeholder="Enter billing address"
                  rows={2}
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  className="border-border/60 !bg-background/35"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="shipping-address">Shipping Address</Label>
                <Textarea
                  id="shipping-address"
                  placeholder="Enter shipping address"
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="border-border/60 !bg-background/35"
                />
              </div>
            </div>
          )}
        </div>

      </form>

    </>
  );
}
