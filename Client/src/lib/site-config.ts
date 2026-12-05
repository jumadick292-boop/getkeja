import type { Metadata } from "next";

export function getPublicSiteUrl(): string | undefined {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) return undefined;

  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

export function getMetadataBase(): URL | undefined {
  const siteUrl = getPublicSiteUrl();
  return siteUrl ? new URL(siteUrl) : undefined;
}

export function getCanonicalAlternates(
  path: string,
): { canonical: string } | undefined {
  return getPublicSiteUrl() ? { canonical: path } : undefined;
}

export function getPublicPageMetadata(
  title: string,
  description: string,
  path: string,
): Metadata {
  return {
    title,
    description,
    alternates: getCanonicalAlternates(path),
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: "website",
      siteName: "Get Keja",
      title,
      description,
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}
