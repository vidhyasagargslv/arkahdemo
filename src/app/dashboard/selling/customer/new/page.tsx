"use client";

import { StoreRouteDraftGate } from "@/components/shared/store-record-gate";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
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
import {
  useReturnToEnquiryConversion,
  useReturnToQuotationConversion,
} from "@/components/crm/enquiry-creation-navigation";

const executives = [
  "Aarav Mehta",
  "Priya Nair",
  "Rohan Kapoor",
  "Ananya Sharma",
] as const;

const quickLinks = [
  { label: "Customer List", href: "/dashboard/selling/customer" },
  { label: "Sales Quotation", href: "/dashboard/selling/sales-quotation" },
  { label: "Sales Order", href: "/dashboard/selling/sales-order" },
  { label: "Final Order", href: "/dashboard/selling/final-order" },
] as const;

function NewCustomerForm() {
  const router = useRouter();
  const returnToEnquiryConversion = useReturnToEnquiryConversion();
  const returnToQuotationConversion = useReturnToQuotationConversion();
  const { leads, saveCustomer } = useCrmStore();
  const searchParams = useSearchParams();
  const leadId = searchParams.get("leadId");
  const sourceLead = leadId
    ? leads.find((item) => item.id === leadId)
    : undefined;

  const initialDigits = sourceLead
    ? sourceLead.mobile.replace(/^\+91\s*/, "").replace(/\D/g, "").slice(0, 10)
    : "";

  const formRef = React.useRef<HTMLFormElement>(null);
  const [customerName, setCustomerName] = React.useState(
    sourceLead?.name ?? ""
  );
  const [mobile, setMobile] = React.useState(initialDigits);
  const [entityType, setEntityType] = React.useState<string>(
    sourceLead ? sourceLead.type.toLowerCase() : ""
  );
  const [address, setAddress] = React.useState(sourceLead?.address ?? "");
  const [taggedExecutive, setTaggedExecutive] = React.useState<string>(
    sourceLead?.tagExecutive ?? ""
  );
  const [customerType, setCustomerType] = React.useState<
    "registered" | "unregistered"
  >(
    sourceLead?.registrationType === "Registered"
      ? "registered"
      : "unregistered"
  );
  const [gstin, setGstin] = React.useState(sourceLead?.gstin ?? "");
  const [billingAddress, setBillingAddress] = React.useState(
    sourceLead?.billingAddress ?? ""
  );
  const [shippingAddress, setShippingAddress] = React.useState(
    sourceLead?.shippingAddress ?? ""
  );
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const handleSave = () => formRef.current?.requestSubmit();
    window.addEventListener("save-new-customer", handleSave);
    return () => window.removeEventListener("save-new-customer", handleSave);
  }, []);

  function handleMobileChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
    setMobile(digitsOnly);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!customerName.trim()) {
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

    if (customerType === "registered" && !gstin.trim()) {
      setError("GSTIN is required for Registered customers.");
      return;
    }

    const saved = saveCustomer(
      {
        name: customerName.trim(),
        mobile: `+91 ${mobile}`,
        entityType: entityType === "company" ? "Company" : "Individual",
        address: address.trim(),
        executive: taggedExecutive || "Vikram Desai",
        type: customerType === "registered" ? "Registered" : "Unregistered",
        gstin: customerType === "registered" ? gstin.trim() : undefined,
        billingAddress:
          customerType === "registered" ? billingAddress.trim() : undefined,
        shippingAddress:
          customerType === "registered" ? shippingAddress.trim() : undefined,
      },
      undefined,
      sourceLead?.id
    );
    toast.success("Customer saved");
    if (
      sourceLead &&
      returnToEnquiryConversion({ type: "lead", customerId: saved.id })
    ) return;
    if (
      sourceLead &&
      returnToQuotationConversion({ type: "lead", customerId: saved.id })
    ) return;
    router.push(`/dashboard/selling/customer/${saved.id}`);
  }

  return (
    <>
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
          {/* Left Column: Core Customer Details */}
          <div className="w-full space-y-5 lg:w-[34rem] lg:shrink-0">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="customer-name">
                  Name <span className="text-[#e24c4c]">*</span>
                </Label>
                <Input
                  id="customer-name"
                  placeholder="Enter name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="border-border/60 !bg-background/35"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="customer-mobile">
                  Mobile Number <span className="text-[#e24c4c]">*</span>
                </Label>
                <div className="flex items-center">
                  <span className="flex h-8 items-center rounded-l-lg border border-r-0 border-border/60 bg-background/35 px-2.5 text-sm text-muted-foreground">
                    +91
                  </span>
                  <Input
                    id="customer-mobile"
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
                <Select
                  value={entityType}
                  onValueChange={(val) => setEntityType(val ?? "")}
                >
                  <SelectTrigger
                    id="entity-type"
                    className="w-full border-border/60 !bg-background/35"
                  >
                    <SelectValue placeholder="Select type">
                      {entityType === "company"
                        ? "Company"
                        : entityType === "individual"
                          ? "Individual"
                          : null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent
                    alignItemWithTrigger={false}
                    sideOffset={4}
                    className="border-border/60 bg-background/80 backdrop-blur-xl"
                  >
                    <SelectItem value="company">Company</SelectItem>
                    <SelectItem value="individual">Individual</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tagged-executive">
                  Sales Executive <span className="text-[#e24c4c]">*</span>
                </Label>
                <Select
                  value={taggedExecutive}
                  onValueChange={(val) => setTaggedExecutive(val ?? "")}
                >
                  <SelectTrigger
                    id="tagged-executive"
                    className="w-full border-border/60 !bg-background/35"
                  >
                    <SelectValue placeholder="Select executive" />
                  </SelectTrigger>
                  <SelectContent
                    alignItemWithTrigger={false}
                    sideOffset={4}
                    className="border-border/60 bg-background/80 backdrop-blur-xl"
                  >
                    {executives.map((exec) => (
                      <SelectItem key={exec} value={exec}>
                        {exec}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="customer-address">Address</Label>
              <Textarea
                id="customer-address"
                placeholder="Enter full address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="border-border/60 !bg-background/35"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="customer-type">Registration</Label>
              <Select
                value={customerType}
                onValueChange={(val) =>
                  setCustomerType(val as "registered" | "unregistered")
                }
              >
                <SelectTrigger
                  id="customer-type"
                  className="w-full border-border/60 !bg-background/35"
                >
                  <SelectValue>
                    {customerType === "registered"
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

          {/* Right Column: Registered Details */}
          {customerType === "registered" && (
            <div data-registration-details className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 duration-300 w-full space-y-5 border-t border-border/60 pt-5 lg:w-[24rem] lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="space-y-2">
                <Label htmlFor="customer-gstin">GSTIN</Label>
                <Input
                  id="customer-gstin"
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

      {/* Quick Links (fixed to right extreme, no card) */}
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

export default function NewCustomerPage() {
  return (
    <StoreRouteDraftGate>
      <NewCustomerForm />
    </StoreRouteDraftGate>
  );
}
