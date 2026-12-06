import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { HOSTED } from "@/lib/hosted/mode";

const description = "Design Arabic poetry and quote posts for Instagram in your browser: real Arabic typesetting with tashkeel, ready-made looks, PNG export. Free, no sign-up — your designs stay on your device.";

// Social cards need absolute image URLs, so the share image is only listed when the public address is known at build time (SITE_URL=https://… npm run build:web).
const siteUrl = process.env.SITE_URL;
const shareImages = siteUrl ? [{ url: "/og-image.png", width: 1200, height: 630, alt: "قبس" }] : undefined;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: "Qabas Studio — Arabic poetry post designer",
  description,
  applicationName: "Qabas Studio",
  icons: { icon: "/logo.svg", apple: "/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  openGraph: { title: "Qabas Studio", description, type: "website", locale: "ar", images: shareImages },
  twitter: { card: siteUrl ? "summary_large_image" : "summary", title: "Qabas Studio", description, images: shareImages },
};

export const viewport: Viewport = { themeColor: "#1c1c1c", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="ltr" suppressHydrationWarning>
      <head>
        {/* fonts served same-origin (no third-party network): local studio = Omar's font folders; web edition = the open-licence fonts copied at build time */}
        <link id="studio-fonts" href={HOSTED ? "/fonts/fonts.css" : "/api/fonts/css"} rel="stylesheet" />
      </head>
      <body className="antialiased bg-background text-foreground">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
