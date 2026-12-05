import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./page";

describe("public privacy information page", () => {
  it("clearly identifies the content as unapproved and dates as unconfirmed", () => {
    render(<PrivacyPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "How information is handled in Get Keja",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Review required before publication",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no last-updated date is asserted/i),
    ).toBeInTheDocument();
  });

  it("covers app data, user-selected location, sharing, choices, and retention limits", () => {
    render(<PrivacyPage />);

    for (const heading of [
      "Information the app may handle",
      "Location information",
      "How information is used",
      "When information may be shared",
      "Your account and privacy controls",
      "Account deletion and retention",
      "Security and service providers",
      "Questions and publication status",
    ]) {
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /use current location.*requests device location permission/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not evidence of continuous live GPS tracking/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /does not claim that information is never shared or sold/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/operational status unverified/i),
    ).toBeInTheDocument();
  });

  it("provides working section links and public links without external destinations", () => {
    render(<PrivacyPage />);

    const ids = [...document.querySelectorAll(".legal-section")].map(
      (section) => section.id,
    );
    const sectionLinks = [
      ...document.querySelectorAll(".legal-page a[href^='#']"),
    ];

    expect(sectionLinks.length).toBeGreaterThan(0);
    expect(
      sectionLinks.every((link) =>
        ids.includes(link.getAttribute("href")!.slice(1)),
      ),
    ).toBe(true);
    expect(screen.getByRole("link", { name: "contact page" })).toHaveAttribute(
      "href",
      "/contact",
    );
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
