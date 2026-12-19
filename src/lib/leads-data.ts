export interface Lead {
  id: string;
  name: string;
  mobile: string;
  type: "Company" | "Individual";
  tagExecutive: string;
  backupExecutive?: string;
  address: string;
  registrationType: "Registered" | "Unregistered";
  gstin?: string;
  billingAddress?: string;
  shippingAddress?: string;
  status: "Open" | "Converted";
  customerId?: string;
}

export const initialLeads: Lead[] = [
  {
    id: "LEAD-001",
    name: "Aarav Mehta",
    mobile: "+91 98201 44120",
    type: "Company",
    tagExecutive: "Vikram Desai",
    address: "42 MG Road, Indiranagar, Bengaluru",
    registrationType: "Registered",
    gstin: "29AABCU9603R1ZM",
    billingAddress: "42 MG Road, Indiranagar, Bengaluru",
    shippingAddress: "42 MG Road, Indiranagar, Bengaluru",
    status: "Open",
  },
  {
    id: "LEAD-002",
    name: "Priya Nair",
    mobile: "+91 98450 33198",
    type: "Individual",
    tagExecutive: "Neha Kulkarni",
    address: "18 Linking Road, Bandra West, Mumbai",
    registrationType: "Unregistered",
    status: "Converted",
    customerId: "CUST-001",
  },
  {
    id: "LEAD-003",
    name: "Rohan Kapoor",
    mobile: "+91 99102 77811",
    type: "Company",
    tagExecutive: "Siddharth Rao",
    address: "7 Connaught Place, New Delhi",
    registrationType: "Registered",
    gstin: "07AAACV1234F1Z5",
    billingAddress: "7 Connaught Place, New Delhi",
    shippingAddress: "7 Connaught Place, New Delhi",
    status: "Open",
  },
];
