"use client";

import { createContext, type Dispatch, type SetStateAction } from "react";

export const SalesOrderEditContext = createContext<{
  approvedOrderId: string | null;
  setApprovedOrderId: (id: string | null) => void;
  setBillingSelectionOrderId: Dispatch<SetStateAction<string | null>>;
}>({
  approvedOrderId: null,
  setApprovedOrderId: () => {},
  setBillingSelectionOrderId: () => {},
});
