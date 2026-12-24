import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/convex-provider";
import "./globals.css";

const font = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });
export const metadata: Metadata = { title: { default: "LendLoop", template: "%s | LendLoop" }, description: "Borrow tools from your neighbors, and lend them yours." };
const appearance = { variables: { colorPrimary: "#1c1d1f", borderRadius: "2px", fontFamily: "var(--font-archivo), sans-serif" } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        <ClerkProvider appearance={appearance} signInFallbackRedirectUrl="/tools" signUpFallbackRedirectUrl="/tools"><ConvexClientProvider>{children}</ConvexClientProvider></ClerkProvider>
      </body>
    </html>
  );
}
