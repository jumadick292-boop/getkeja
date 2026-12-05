import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("public homepage", () => {
  it("explains the mobile product and separates it from the public website", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { name: "Find your next keja." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /customer and provider workflows happen in the mobile app/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Explore homes that fit your search.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Keep wallet activity in view." }),
    ).toBeInTheDocument();
    expect(screen.getByText("Location-based discovery")).toBeInTheDocument();
    expect(
      screen.getByText("Search filters and listing details"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Keep property activity moving." }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Find the service category you need.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /submitting a request does not guarantee provider availability or acceptance/i,
      ),
    ).toBeInTheDocument();
  });

  it("includes the requested audiences and service groups without availability guarantees", () => {
    render(<HomePage />);

    for (const audience of [
      "Property seekers",
      "Landlords and property managers",
      "Agents and caretakers",
      "Home-service providers",
    ]) {
      expect(
        screen.getByRole("heading", { name: audience }),
      ).toBeInTheDocument();
    }

    for (const service of [
      "Moving",
      "Laundry",
      "Waste collection",
      "Cleaning",
      "Plumbing and electrical",
      "Home maintenance",
      "Installation",
      "Finishing and renovation",
    ]) {
      expect(
        screen.getByRole("heading", { name: service }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /not a claim that every role has an independent dashboard/i,
      ),
    ).toBeInTheDocument();
  });

  it("links each service card and the overview to the service pages", () => {
    render(<HomePage />);

    const destinations = {
      Moving: "/services/moving",
      Laundry: "/services/laundry",
      "Waste collection": "/services/waste-collection",
      Cleaning: "/services/cleaning-property-care",
      "Plumbing and electrical": "/services/plumbing-electrical",
      "Home maintenance": "/services/home-maintenance",
      Installation: "/services/technical-installation",
      "Finishing and renovation": "/services/finishing-renovation",
    };

    for (const [family, href] of Object.entries(destinations)) {
      expect(
        screen.getByRole("link", { name: `Explore ${family} services` }),
      ).toHaveAttribute("href", href);
    }

    expect(
      screen.getByRole("link", { name: /explore all home services/i }),
    ).toHaveAttribute("href", "/services");

    for (const link of document.querySelectorAll(".hr-service-card")) {
      expect(link.querySelector("a, button, [tabindex]")).toBeNull();
    }
  });

  it("keeps app screenshots clearly identified as placeholders and uses local illustrations", () => {
    render(<HomePage />);

    expect(
      screen.getAllByText(
        /illustrative placeholder — not a get keja app screenshot/i,
      ),
    ).toHaveLength(2);
    const images = screen.getAllByRole("img");
    expect(images.length).toBeGreaterThan(10);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.includes("/illustrations/"),
      ),
    ).toBe(true);
  });

  it("routes app CTAs to the download page and other public content to existing routes", () => {
    render(<HomePage />);

    const appLinks = screen.getAllByRole("link", { name: /explore the app/i });
    expect(appLinks).toHaveLength(2);
    expect(
      appLinks.every((link) => link.getAttribute("href") === "/download"),
    ).toBe(true);
    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
    expect(
      screen.getByRole("link", { name: /visit all faqs/i }),
    ).toHaveAttribute("href", "/faq");
  });

  it("links its concise Wallet introduction to the dedicated public page", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("link", { name: /explore get keja wallet/i }),
    ).toHaveAttribute("href", "/features/wallet");
    expect(
      screen.getByText(/available and pending funds/i),
    ).toBeInTheDocument();
  });
});
