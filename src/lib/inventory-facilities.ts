import type { StockLocation } from "./procurement-engine";

export interface InventoryFacility {
  id: StockLocation;
  name: string;
  address: string;
}

export type InventoryFacilities = Record<StockLocation, InventoryFacility>;

export function createDefaultFacilities(): InventoryFacilities {
  return {
    Warehouse: { id: "Warehouse", name: "Warehouse", address: "" },
    Store: { id: "Store", name: "Store", address: "" },
  };
}
