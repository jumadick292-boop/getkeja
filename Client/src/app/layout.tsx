import type { Metadata } from "next";
import "./globals.css";
import { getMetadataBase } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Get Keja",
  metadataBase: getMetadataBase(),
  description:
    "Discover Get Keja, a mobile platform for property and home services.",
  robots: {
    index: false,
    follow: false,
  },
  applicationName: "Get Keja",
  openGraph: {
    type: "website",
    siteName: "Get Keja",
    title: "Get Keja",
    description:
      "Discover Get Keja, a mobile platform for property and home services.",
  },
  twitter: {
    card: "summary",
    title: "Get Keja",
    description:
      "Discover Get Keja, a mobile platform for property and home services.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
