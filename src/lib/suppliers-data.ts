export interface Supplier {
  id: string;
  name: string;
  mobile: string;
  entityType: "Company" | "Individual";
  address: string;
  type: "Registered" | "Unregistered";
  gstin?: string;
  billingAddress?: string;
  shippingAddress?: string;
}

export const initialSuppliers: Supplier[] = [
  {
    id: "SUP-001",
    name: "Signify Innovations (Philips)",
    mobile: "+91 98204 55110",
    entityType: "Company",
    address: "DLF Cyber City, Phase II, Gurugram",
    type: "Registered",
    gstin: "06AABCS1429B1ZS",
    billingAddress: "DLF Cyber City, Phase II, Gurugram",
    shippingAddress: "Plot 14, Industrial Area, Manesar",
  },
  {
    id: "SUP-002",
    name: "Havells India Ltd",
    mobile: "+91 98112 34098",
    entityType: "Company",
    address: "QRG Towers, Sector 126, Noida",
    type: "Registered",
    gstin: "09AAACH0214K1Z5",
    billingAddress: "QRG Towers, Sector 126, Noida",
    shippingAddress: "QRG Towers, Sector 126, Noida",
  },
  {
    id: "SUP-003",
    name: "Wipro Lighting",
    mobile: "+91 99001 66234",
    entityType: "Company",
    address: "Doddakannelli, Sarjapur Road, Bengaluru",
    type: "Registered",
    gstin: "29AAACW0387R1Z1",
    billingAddress: "Doddakannelli, Sarjapur Road, Bengaluru",
    shippingAddress: "Peenya Industrial Area, Bengaluru",
  },
  {
    id: "SUP-004",
    name: "Syska LED",
    mobile: "+91 98230 77890",
    entityType: "Company",
    address: "718/A, Kothrud Industrial Estate, Pune",
    type: "Unregistered",
  },
];
