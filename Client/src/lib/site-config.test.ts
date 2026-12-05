import { afterEach, describe, expect, it } from "vitest";
import { getPublicPageMetadata, getPublicSiteUrl } from "./site-config";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});

describe("public site metadata", () => {
  it("omits canonical data until a valid public web origin is configured", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(getPublicSiteUrl()).toBeUndefined();
    expect(
      getPublicPageMetadata("About Get Keja", "About description.", "/about")
        .alternates,
    ).toBeUndefined();

    process.env.NEXT_PUBLIC_SITE_URL = "ftp://getkeja.example";
    expect(getPublicSiteUrl()).toBeUndefined();
  });

  it("provides unique indexable, canonical and social metadata for a public route", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://getkeja.example";

    expect(
      getPublicPageMetadata("About Get Keja", "About description.", "/about"),
    ).toMatchObject({
      title: "About Get Keja",
      description: "About description.",
      alternates: { canonical: "/about" },
      robots: { index: true, follow: true },
      openGraph: {
        type: "website",
        siteName: "Get Keja",
        title: "About Get Keja",
        description: "About description.",
      },
      twitter: {
        card: "summary",
        title: "About Get Keja",
        description: "About description.",
      },
    });
  });
});
