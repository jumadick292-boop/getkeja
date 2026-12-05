import { describe, expect, it } from "vitest";
import robots from "./robots";

describe("public robots policy", () => {
  it("allows public marketing pages and disallows internal workspaces", () => {
    const policy = robots();

    expect(policy.rules).toMatchObject({
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/moderator", "/login", "/forbidden"],
    });
  });

  it("only advertises a sitemap when the public origin is configured", () => {
    const original = process.env.NEXT_PUBLIC_SITE_URL;
    try {
      delete process.env.NEXT_PUBLIC_SITE_URL;
      expect(robots().sitemap).toBeUndefined();

      process.env.NEXT_PUBLIC_SITE_URL = "https://getkeja.example";
      expect(robots().sitemap).toBe("https://getkeja.example/sitemap.xml");
    } finally {
      if (original === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = original;
    }
  });
});
