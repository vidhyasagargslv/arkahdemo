export type MockItemStatus = "Open" | "Closed" | "Converted";

export interface Item {
  id: string;
  itemName: string;
  maintainStock?: boolean;
  itemCode: string;
  hsnCode?: string;
  gstRate?: number;
  brand?: "Philips" | "Others";
  itemGroup?: "Product" | "Accessories";
  uom: "PCS" | "Meter";
  status?: MockItemStatus;
  convertedToItemId?: string;
  dlp?: number;
  previousDlp?: number;
  dlpUpdatedAt?: string;
}

export const initialItems: Item[] = [
  {
    id: "ITEM-001",
    itemName: "LED Panel Light 18W",
    itemCode: "871869967123",
    brand: "Philips",
    itemGroup: "Product",
    uom: "PCS",
    dlp: 480,
    dlpUpdatedAt: "2026-12-01",
  },
  {
    id: "ITEM-002",
    itemName: "COB Spotlight 12W Warm White",
    itemCode: "871869967456",
    brand: "Philips",
    itemGroup: "Product",
    uom: "PCS",
    dlp: 360,
    dlpUpdatedAt: "2026-12-01",
  },
  {
    id: "ITEM-003",
    itemName: "LED Strip 24V",
    itemCode: "ARK-STR-24V",
    brand: "Others",
    itemGroup: "Accessories",
    uom: "Meter",
  },
];

type MockItem = Item & { status: "Open" | "Converted" };

export const INITIAL_MOCK_ITEMS: MockItem[] = [
  {
    id: "MOCK-001",
    itemName: "3W TrueFit JB LED Downlight WW",
    itemCode: "929002248349",
    brand: "Philips",
    itemGroup: "Product",
    uom: "PCS",
    status: "Open",
  },
  {
    id: "MOCK-002",
    itemName: "30W 45V 600mA Outdoor Driver",
    itemCode: "919415811139",
    brand: "Philips",
    itemGroup: "Product",
    uom: "PCS",
    status: "Open",
  },
  {
    id: "MOCK-003",
    itemName: "BN308C LED40S-5700 L120 PSU WH",
    itemCode: "919515814620",
    brand: "Philips",
    itemGroup: "Product",
    uom: "PCS",
    status: "Converted",
  },
  {
    id: "MOCK-004",
    itemName: "Magnetic Track Profile 2M Black",
    itemCode: "",
    brand: "Others",
    itemGroup: "Accessories",
    uom: "Meter",
    status: "Open",
  },
];

