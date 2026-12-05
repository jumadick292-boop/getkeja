import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import FaqPage from "./page";

describe("public FAQ page", () => {
  it("organizes common questions into navigable topic sections", () => {
    render(<FaqPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Answers for your next step.",
      }),
    ).toBeInTheDocument();
    for (const [title, id] of [
      ["About the app", "about-the-app"],
      ["Finding and enquiring about property", "property-seekers"],
      ["Owners, managers, agents, and caretakers", "property-teams"],
      ["Home-service requests and providers", "home-services"],
      ["Get Keja Wallet", "wallet"],
      ["Accounts and support", "accounts-and-support"],
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `#${id}`,
      );
    }
  });

  it("answers questions without promising provider, property, or service availability", () => {
    render(<FaqPage />);

    for (const question of [
      "Can I search and filter property listings?",
      "Do agents and caretakers have separate dashboards?",
      "Does a category mean a provider is available in my area?",
      "How do service providers participate?",
      "Where can I download the Get Keja app?",
    ]) {
      expect(screen.getByText(question)).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /submitting a request does not guarantee provider availability or acceptance/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /does not promise jobs, earnings, commissions, or payouts/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no response time is promised/i),
    ).toBeInTheDocument();
  });

  it("uses native keyboard-operable disclosure details and public links only", () => {
    render(<FaqPage />);

    const disclosures = document.querySelectorAll("details");
    expect(disclosures.length).toBeGreaterThanOrEqual(10);
    for (const disclosure of disclosures) {
      expect(disclosure.querySelector("summary")).not.toBeNull();
    }

    for (const [label, href] of [
      [/view app download information/i, "/download"],
      [/view contact information/i, "/contact"],
      [/how it works/i, "/how-it-works"],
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

  it("covers the wallet boundaries and links to the dedicated explanation", () => {
    render(<FaqPage />);

    for (const question of [
      "Which methods can I use to add money to my wallet?",
      "Can I use my wallet to pay any invoice?",
      "Can I use pending funds to pay an invoice?",
      "Does switching roles combine wallet balances?",
    ]) {
      expect(screen.getByText(question)).toBeInTheDocument();
    }

    expect(
      screen.getAllByRole("link", { name: /learn about get keja wallet/i })[0],
    ).toHaveAttribute("href", "/features/wallet");
    expect(
      screen.getByText(/do not assume every rental, property, service/i),
    ).toBeInTheDocument();
  });
});
