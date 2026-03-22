import type React from "react";

import type { Metadata } from "next";

import { Analytics } from "@vercel/analytics/next";

import { PerformanceProvider } from "@/components/performance-provider";
import { ThemeProvider } from "@/components/theme-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: "Jar 3D Customizer",
  description:
    "Advanced 3D product customization platform with high-fidelity rendering, real-time localization, and seamless e-commerce integration.",
  generator: "v0.app",
  icons: {
    icon: "/PackTHC Logo.webp",
    apple: "/PackTHC Logo.webp",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased" suppressHydrationWarning>
        <PerformanceProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme="light"
            forcedTheme="light"
            disableTransitionOnChange
          >
            {children}
            <Analytics />
          </ThemeProvider>
        </PerformanceProvider>
      </body>
    </html>
  );
}
