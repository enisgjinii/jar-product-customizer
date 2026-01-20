import type React from "react";

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "react-hot-toast";

import { ThemeProvider } from "@/components/theme-provider";

import "./globals.css";

const _geist = Geist({ subsets: ["latin"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Jar 3D Customizer",
  description:
    "Advanced 3D product customization platform with high-fidelity rendering, real-time localization, and seamless e-commerce integration.",
  generator: "v0.app",
  icons: {
    icon: "/favicon-new.png",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`font-sans antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          forcedTheme="light"
          disableTransitionOnChange
        >
          {children}
          <Toaster
            position="top-center"
            toastOptions={{
              className: "text-sm font-medium",
              style: { background: "#333", color: "#fff" },
            }}
          />
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
