import { afterEach, describe, expect, it } from "vitest";
import sitemap from "./sitemap";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});

describe("public sitemap", () => {
  it("stays empty until an approved public origin is configured", () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(sitemap()).toEqual([]);
  });

  it("contains exactly the twenty-two public routes with a valid configured origin", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://getkeja.example";

    expect(sitemap().map(({ url }) => url)).toEqual([
      "https://getkeja.example/",
      "https://getkeja.example/about",
      "https://getkeja.example/benefits",
      "https://getkeja.example/contact",
      "https://getkeja.example/download",
      "https://getkeja.example/faq",
      "https://getkeja.example/features",
      "https://getkeja.example/features/wallet",
      "https://getkeja.example/how-it-works",
      "https://getkeja.example/privacy",
      "https://getkeja.example/services",
      "https://getkeja.example/services/plumbing-electrical",
      "https://getkeja.example/services/home-maintenance",
      "https://getkeja.example/services/laundry",
      "https://getkeja.example/services/cleaning-property-care",
      "https://getkeja.example/services/pest-control",
      "https://getkeja.example/services/landscaping-gardening",
      "https://getkeja.example/services/moving",
      "https://getkeja.example/services/waste-collection",
      "https://getkeja.example/services/technical-installation",
      "https://getkeja.example/services/finishing-renovation",
      "https://getkeja.example/terms",
    ]);
  });

  it("omits a sitemap for invalid or non-web origin values", () => {
    for (const value of [
      "not-a-url",
      "ftp://getkeja.example",
      "https://getkeja.example/path",
      "https://user:pass@getkeja.example",
    ]) {
      process.env.NEXT_PUBLIC_SITE_URL = value;
      expect(sitemap()).toEqual([]);
    }
  });
});
