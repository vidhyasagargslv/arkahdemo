import {
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Users,
} from "lucide-react";

export const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "crm", label: "CRM", icon: Users },
  { id: "buying", label: "Buying", icon: ShoppingCart },
  { id: "selling", label: "Selling", icon: Receipt },
  { id: "stock", label: "Stock", icon: Package },
  { id: "configuration", label: "Configuration", icon: Settings },
] as const;

export const subNavMap: Record<
  string,
  readonly { id: string; label: string }[]
> = {
  overview: [
    { id: "budget-allocation", label: "Budget Allocation" },
  ],
  crm: [
    { id: "workflow", label: "Workflow" },
    { id: "enquiry", label: "Enquiry" },
    { id: "lead", label: "Lead" },
  ],
  buying: [
    { id: "purchase-list", label: "Purchase List" },
    { id: "purchase-order", label: "Purchase Order" },
    { id: "grn", label: "GRN" },
    { id: "supplier", label: "Supplier" },
  ],
  selling: [
    { id: "sales-quotation", label: "Sales Quotation" },
    { id: "sales-order", label: "Sales Order" },
    { id: "final-order", label: "Final Order" },
    { id: "customer", label: "Customer" },
  ],
  stock: [
    { id: "item", label: "Item" },
    { id: "mock-items", label: "Mock Items" },
    { id: "inventory", label: "Inventory" },
    { id: "facility", label: "Facility" },
  ],
  configuration: [
    { id: "settings", label: "Settings" },
  ],
};

export const profileOptions = [
  { id: "theme", label: "Theme" },
  { id: "logout", label: "Sign out" },
] as const;
