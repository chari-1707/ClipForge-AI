"use client";

import { useState, type ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";

const clerkAppearance = {
  variables: {
    colorPrimary: "#3b82f6",
    colorBackground: "#0e0e12",
    colorInputBackground: "#14141a",
    colorInputText: "#f4f4f5",
    colorText: "#f4f4f5",
    colorTextSecondary: "#a1a1aa",
    colorNeutral: "#f4f4f5",
    colorDanger: "#ef4444",
    colorSuccess: "#10b981",
    borderRadius: "0.625rem",
    fontFamily: "var(--font-geist), Inter, system-ui, sans-serif",
  },
  elements: {
    card: "bg-[#0e0e12] border border-white/[0.08] shadow-2xl",
    headerTitle: "text-[#f4f4f5] tracking-tight",
    headerSubtitle: "text-[#a1a1aa]",
    socialButtonsBlockButton:
      "bg-[#14141a] border border-white/[0.09] text-[#f4f4f5] hover:bg-[#1b1b22]",
    formButtonPrimary:
      "bg-[#f4f4f5] text-[#09090b] hover:bg-white font-medium shadow-none",
    formFieldInput:
      "bg-[#14141a] border border-white/[0.09] text-[#f4f4f5] focus:border-[#3b82f6]",
    footerActionLink: "text-[#60a5fa] hover:text-[#93c5fd]",
    dividerLine: "bg-white/[0.08]",
    dividerText: "text-[#71717a]",
  },
};

export function Providers({
  children,
  clerkEnabled,
}: {
  children: ReactNode;
  clerkEnabled: boolean;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  const tree = (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#131318",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#f4f4f5",
          },
        }}
      />
    </QueryClientProvider>
  );

  if (!clerkEnabled) {
    return tree;
  }

  return <ClerkProvider appearance={clerkAppearance}>{tree}</ClerkProvider>;
}
