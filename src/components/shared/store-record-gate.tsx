"use client";

import { Fragment, Suspense, useEffect, useState, type ReactNode } from "react";
import { notFound, useRouter, useSearchParams } from "next/navigation";

import { useCrmStore } from "@/lib/crm-store";

export function StoreLoading() {
  return (
    <div
      className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground"
      role="status"
    >
      Loading records…
    </div>
  );
}

function useStoreReady(hydrated: boolean) {
  const [mounted, setMounted] = useState(false);

  // The provider can load storage before React hydrates this Suspense boundary.
  // Match the server's loading markup until this gate has mounted on the client.
  useEffect(() => setMounted(true), []);

  return mounted && hydrated;
}

export function StoreHydrationGate({ children }: { children: ReactNode }) {
  const { hydrated } = useCrmStore();
  const { bfcacheId } = useRouter();
  return useStoreReady(hydrated)
    ? <Fragment key={bfcacheId}>{children}</Fragment>
    : <StoreLoading />;
}

function RouteDraft({ children }: { children: ReactNode }) {
  const query = useSearchParams().toString();
  return <Fragment key={query}>{children}</Fragment>;
}

export function StoreRouteDraftGate({ children }: { children: ReactNode }) {
  return (
    <StoreHydrationGate>
      <Suspense fallback={<StoreLoading />}>
        <RouteDraft>{children}</RouteDraft>
      </Suspense>
    </StoreHydrationGate>
  );
}

/** Wait for CRM localStorage hydration before treating a missing record as 404. */
export function StoreRecordGate<T>({
  hydrated,
  record,
  children,
}: {
  hydrated: boolean;
  record: T | undefined | null;
  children: (record: T) => ReactNode;
}) {
  if (!useStoreReady(hydrated)) {
    return <StoreLoading />;
  }

  if (!record) {
    notFound();
  }

  return <>{children(record)}</>;
}
