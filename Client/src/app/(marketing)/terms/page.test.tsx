import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TermsPage from "./page";

describe("public terms information page", () => {
  it("labels the content as a draft and withholds unverified legal terms", () => {
    render(<TermsPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Using the Get Keja mobile platform",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Draft summary — legal review required",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no last-updated date is asserted/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /governing law.*limitation of liability.*must be drafted/i,
      ),
    ).toBeInTheDocument();
  });

  it("explains supported workflows and clearly qualifies their outcomes", () => {
    render(<TermsPage />);

    for (const heading of [
      "The platform and its role",
      "Accounts and user information",
      "Property listings and rental workflows",
      "Roles and permissions",
      "Home-service requests and quotations",
      "Communications, uploaded content, and conduct",
      "Availability and limitations",
      "Pausing, deletion, and account restrictions",
      "Terms requiring confirmation",
    ]) {
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /does not guarantee that each listing is current, accurate, available, or suitable/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /submitting a request does not guarantee provider availability or acceptance/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /no commission, earnings, payout, or settlement capability is promised/i,
      ),
    ).toBeInTheDocument();
  });

  it("has navigable sections and links only to public site routes", () => {
    render(<TermsPage />);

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
    expect(
      screen.getByRole("link", { name: "privacy information page" }),
    ).toHaveAttribute("href", "/privacy");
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
