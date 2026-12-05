import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import BenefitsPage from "./page";

describe("public benefits page", () => {
  it("shows a task and app-supported steps for each audience", () => {
    render(<BenefitsPage />);

    const comparison = screen.getByRole("region", {
      name: "A clearer view of the next task.",
    });
    const cards = within(comparison).getAllByRole("article");
    expect(cards).toHaveLength(5);

    for (const audience of [
      "Property seekers",
      "Property owners and eligible managers",
      "Agents and caretakers",
      "Home-service customers",
      "Eligible service providers",
    ]) {
      expect(
        within(comparison).getByRole("heading", { name: audience }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(/Browse published listings, refine searches/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/role-based permissions/i)).toBeInTheDocument();
    expect(
      screen.getByText(/permissions assigned to the account/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/submit a request in the app/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /submit quotations where the supported workflow allows/i,
      ),
    ).toBeInTheDocument();
  });

  it("states the exact service availability caveat and qualifies provider participation", () => {
    render(<BenefitsPage />);

    expect(
      screen.getByText(
        /Available categories and providers depend on current service coverage\. Submitting a request does not guarantee provider availability or acceptance\./i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/applicable onboarding and approval requirements/i),
    ).toHaveLength(2);
    expect(
      screen.getByText(
        /does not promise jobs, earnings, commissions, or payouts/i,
      ),
    ).toBeInTheDocument();
  });

  it("links to public information routes and uses descriptive local images", () => {
    render(<BenefitsPage />);

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(5);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.startsWith("/illustrations/"),
      ),
    ).toBe(true);

    for (const [label, href] of [
      [/explore features/i, "/features"],
      [/how it works/i, "/how-it-works"],
      [/faqs/i, "/faq"],
      [/get the app/i, "/download"],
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
