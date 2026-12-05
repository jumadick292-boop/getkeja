import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import FeaturesPage from "./page";

describe("public features page", () => {
  it("explains property discovery tools and their mobile-app context", () => {
    render(<FeaturesPage />);

    expect(
      screen.getByRole("heading", {
        name: "Useful tools for property and home-service journeys.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /property and provider workflows happen in the mobile app/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "View balances, fund your wallet, and pay eligible invoices.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /learn about get keja wallet/i }),
    ).toHaveAttribute("href", "/features/wallet");

    for (const feature of [
      "Search and filter",
      "Review listing details",
      "Save properties and searches",
      "Compare options",
      "Enquire and request viewings",
      "Continue application steps",
    ]) {
      expect(screen.getByText(feature)).toBeInTheDocument();
    }
  });

  it("covers permitted property-team workflows and qualifies agent and caretaker access", () => {
    render(<FeaturesPage />);

    expect(
      screen.getByText(/property and listing information and media/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Review and handle property enquiries."),
    ).toBeInTheDocument();
    expect(screen.getByText(/viewing workflows/i)).toBeInTheDocument();
    expect(screen.getByText(/tenant-onboarding steps/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /assignment-scoped workflows.*not a claim of an independent dashboard/i,
      ),
    ).toBeInTheDocument();
  });

  it("shows relevant service groups and the exact availability qualification", () => {
    render(<FeaturesPage />);

    for (const category of [
      "Moving and relocation",
      "Laundry and textile care",
      "Cleaning and property care",
      "Waste collection",
      "Plumbing and electrical",
      "Home maintenance and repairs",
      "Technical installation",
      "Finishing and renovation",
    ]) {
      expect(
        screen.getByRole("heading", { name: category }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/every category has the same job-management workflow/i),
    ).toBeInTheDocument();
  });

  it("links each service entry and the overview to the service pages", () => {
    render(<FeaturesPage />);

    const destinations = {
      "Moving and relocation": "/services/moving",
      "Laundry and textile care": "/services/laundry",
      "Cleaning and property care": "/services/cleaning-property-care",
      "Waste collection": "/services/waste-collection",
      "Plumbing and electrical": "/services/plumbing-electrical",
      "Home maintenance and repairs": "/services/home-maintenance",
      "Technical installation": "/services/technical-installation",
      "Finishing and renovation": "/services/finishing-renovation",
    };

    for (const [family, href] of Object.entries(destinations)) {
      expect(
        screen.getByRole("link", { name: `Explore ${family} services` }),
      ).toHaveAttribute("href", href);
    }

    expect(
      screen.getByRole("link", { name: /browse all home services/i }),
    ).toHaveAttribute("href", "/services");

    for (const link of document.querySelectorAll(".p3-service-card")) {
      expect(link.querySelector("a, button, [tabindex]")).toBeNull();
    }
  });

  it("uses accessible local illustrations and only links to public information routes", () => {
    render(<FeaturesPage />);

    const images = screen.getAllByRole("img");
    expect(images.length).toBeGreaterThan(8);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.startsWith("/illustrations/"),
      ),
    ).toBe(true);
    expect(
      screen.getByRole("link", { name: /follow the seeker journey/i }),
    ).toHaveAttribute("href", "/how-it-works#property-seekers");
    expect(
      screen.getByRole("link", { name: /common questions/i }),
    ).toHaveAttribute("href", "/faq");
    expect(
      screen.getAllByRole("link", { name: /app download information/i })[0],
    ).toHaveAttribute("href", "/download");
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
    expect(
      within(screen.getByRole("main")).getByRole("heading", {
        name: "Start with the category that fits your request.",
      }),
    ).toBeInTheDocument();
  });

  it("describes only verified customer-wallet methods and eligible invoice use", () => {
    render(<FeaturesPage />);

    expect(
      screen.getByText(/M-Pesa STK and Pesapal funding/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/invoices eligible for wallet payment/i),
    ).toBeInTheDocument();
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
