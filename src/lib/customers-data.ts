export interface Customer {
  id: string;
  name: string;
  mobile: string;
  entityType: "Company" | "Individual";
  address: string;
  executive: string;
  backupExecutive?: string;
  type: "Registered" | "Unregistered";
  gstin?: string;
  billingAddress?: string;
  shippingAddress?: string;
  leadId?: string;
}

export const initialCustomers: Customer[] = [
  {
    id: "CUST-001",
    name: "Priya Nair",
    mobile: "+91 98450 33198",
    entityType: "Individual",
    address: "18 Linking Road, Bandra West, Mumbai",
    executive: "Neha Kulkarni",
    type: "Unregistered",
    leadId: "LEAD-002",
  },
  {
    id: "CUST-002",
    name: "Studio Axis Architects",
    mobile: "+91 98201 44120",
    entityType: "Company",
    address: "42 MG Road, Indiranagar, Bengaluru",
    executive: "Vikram Desai",
    type: "Registered",
    gstin: "29AABCU9603R1ZM",
    billingAddress: "42 MG Road, Indiranagar, Bengaluru",
    shippingAddress: "42 MG Road, Indiranagar, Bengaluru",
  },
  {
    id: "CUST-003",
    name: "Vertex Hospitality Group",
    mobile: "+91 99102 77811",
    entityType: "Company",
    address: "7 Connaught Place, New Delhi",
    executive: "Siddharth Rao",
    type: "Unregistered",
  },
];
