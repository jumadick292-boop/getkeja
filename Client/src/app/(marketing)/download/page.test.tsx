import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DownloadPage from "./page";

describe("public download page", () => {
  it("makes app availability and mobile workflow clear", () => {
    render(<DownloadPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Continue your Get Keja journey on mobile.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Official download links are not available yet.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /customers and providers use the app for property discovery, property-related workflows, and home-service requests/i,
      ),
    ).toBeInTheDocument();
  });

  it("gives platform-specific safe instructions without publishing unverified store destinations", () => {
    render(<DownloadPage />);

    expect(
      screen.getByRole("heading", { name: "Google Play" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Apple App Store" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/do not install an apk from an unofficial source/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /neither store currently has a verified get keja download link/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Link coming soon")).toHaveLength(2);
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole("link")
        .every(
          (link) =>
            !/play\.google\.com|apps\.apple\.com|market:\/\/|itms-apps:\/\//i.test(
              link.getAttribute("href") ?? "",
            ),
        ),
    ).toBe(true);
  });

  it("uses a clearly labelled local illustration and real public next steps", () => {
    render(<DownloadPage />);

    const illustration = screen.getByRole("img", {
      name: "Get Keja platform illustration, not an app screenshot",
    });
    expect(illustration.getAttribute("src")).toBe(
      "/illustrations/hero-property-discovery.svg",
    );
    for (const [label, href] of [
      [/explore features/i, "/features"],
      [/how it works/i, "/how-it-works"],
      [/read faqs/i, "/faq"],
    ] as const) {
      expect(
        screen
          .getAllByRole("link", { name: label })
          .some((link) => link.getAttribute("href") === href),
      ).toBe(true);
    }
    expect(
      screen
        .getAllByRole("link")
        .every(
          (link) =>
            !/\/(admin|moderator|login|dashboard)(\/|$)/i.test(
              link.getAttribute("href") ?? "",
            ),
        ),
    ).toBe(true);
  });
});
