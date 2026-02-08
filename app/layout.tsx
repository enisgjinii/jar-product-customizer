import type React from "react";

import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";

import { Analytics } from "@vercel/analytics/next";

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

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument-sans",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${instrumentSans.variable} font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          forcedTheme="light"
          disableTransitionOnChange
        >
          {children}
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
