import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "Qabas Studio",
  description: "Arabic poetry post editor for قَبَس",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="ltr" suppressHydrationWarning>
      <head>
        {/* Omar's local fonts, served same-origin (no network) */}
        {/* eslint-disable-next-line @next/next/no-css-tags -- generated local font catalog, not a static stylesheet */}
        <link id="studio-fonts" href="/api/fonts/css" rel="stylesheet" />
      </head>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
