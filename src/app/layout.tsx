import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { ConvexClientProvider } from "@/components/convex-provider";
import "./globals.css";

const font = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument" });
export const metadata: Metadata = { title: { default: "LendLoop", template: "%s | LendLoop" }, description: "Borrow what you need. Lend what you don’t." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        <ClerkProvider signInFallbackRedirectUrl="/tools" signUpFallbackRedirectUrl="/tools"><ConvexClientProvider>{children}</ConvexClientProvider></ClerkProvider>
      </body>
    </html>
  );
}
