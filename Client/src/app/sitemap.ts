import type { MetadataRoute } from "next";
import { getPublicSiteUrl } from "@/lib/site-config";

const publicRoutes = [
  "/",
  "/about",
  "/benefits",
  "/contact",
  "/download",
  "/faq",
  "/features",
  "/features/wallet",
  "/how-it-works",
  "/privacy",
  "/services",
  "/services/plumbing-electrical",
  "/services/home-maintenance",
  "/services/laundry",
  "/services/cleaning-property-care",
  "/services/pest-control",
  "/services/landscaping-gardening",
  "/services/moving",
  "/services/waste-collection",
  "/services/technical-installation",
  "/services/finishing-renovation",
  "/terms",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getPublicSiteUrl();
  if (!siteUrl) return [];

  return publicRoutes.map((path) => ({
    url: new URL(path, `${siteUrl}/`).toString(),
  }));
}
