"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { useAuthStore } from "@/core/stores/useAuthStore";

export function ReactQueryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const token = useAuthStore(state => state.token);
  return <SessionQueries key={token ?? "anonymous"}>{children}</SessionQueries>;
}

function SessionQueries({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
