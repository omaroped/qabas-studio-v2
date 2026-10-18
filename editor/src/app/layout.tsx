import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { HOSTED } from "@/lib/hosted/mode";

export const metadata: Metadata = {
  title: "Qabas Studio",
  description: "Arabic poetry post editor for قَبَس",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="ltr" suppressHydrationWarning>
      <head>
        {/* fonts served same-origin (no third-party network): local studio = Omar's font folders; web edition = the open-licence fonts copied at build time */}
        {/* eslint-disable-next-line @next/next/no-css-tags -- generated local font catalog, not a static stylesheet */}
        <link id="studio-fonts" href={HOSTED ? "/fonts/fonts.css" : "/api/fonts/css"} rel="stylesheet" />
      </head>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
