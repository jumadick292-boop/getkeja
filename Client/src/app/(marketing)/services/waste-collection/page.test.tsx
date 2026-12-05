import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import WasteCollectionServicesPage, { metadata } from "./page";

describe("waste collection services page", () => {
  it("uses a distinct heading and page metadata with the existing canonical safeguards", () => {
    render(<WasteCollectionServicesPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Waste collection requests through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Waste collection requests | Get Keja");
    expect(metadata.description).toMatch(/waste-collection categories/i);
    expect(metadata.openGraph).toMatchObject({
      title: "Waste collection requests | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Waste collection requests | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/waste-collection"
        : undefined,
    );
  });

  it("shows residential, estate, bulk, scheduled and other seeded examples", () => {
    render(<WasteCollectionServicesPage />);

    const categories = screen.getByRole("region", {
      name: "Catalogue examples for different collection needs.",
    });
    for (const category of [
      "Residential waste collection",
      "Commercial waste collection",
      "Apartment/estate collection",
      "Scheduled collection",
      "One-time collection",
      "Bulk waste collection",
      "Recycling collection",
      "Household garbage collection",
      "Bulky waste pickup",
      "Organic / green waste",
    ]) {
      expect(within(categories).getByText(category)).toBeInTheDocument();
    }
    expect(
      within(categories).getByText(/not a live list of enabled services/i),
    ).toBeInTheDocument();
  });

  it("distinguishes property-linked requests from marketplace details and operations", () => {
    render(<WasteCollectionServicesPage />);

    expect(
      screen.getByText(/property-linked waste form in the app source/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /separate, older workflow—not the same as the unified marketplace/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /does not establish that every optional field is currently presented/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /after a quotation is accepted, a provider may create a collection job/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /recurring collection agreement is a separate workflow/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /whether each flow is released or operating in production has not been confirmed/i,
      ),
    ).toBeInTheDocument();
  });

  it("provides accessible native FAQs and links only to existing public routes", () => {
    render(<WasteCollectionServicesPage />);

    expect(document.querySelectorAll("details")).toHaveLength(7);
    expect(
      screen.getByText(
        "Does recycling collection guarantee that items are recycled?",
        {
          selector: "summary",
        },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /does not establish a downstream recycling destination/i,
      ),
    ).toBeInTheDocument();

    const links = screen.getAllByRole("link");
    expect(
      links.every((link) =>
        ["/download", "/services"].includes(link.getAttribute("href") ?? ""),
      ),
    ).toBe(true);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
  });

  it("uses a qualified illustration and avoids unsupported collection promises", () => {
    render(<WasteCollectionServicesPage />);

    const image = screen.getByRole("img", {
      name: /illustration of a waste bin and recycling symbol/i,
    });
    expect(image.getAttribute("src")).toBe("/illustrations/service-waste.svg");
    expect(
      screen.queryByText(
        /guaranteed collection|licensed waste handlers|certified recyclers|24\/7 emergency/i,
      ),
    ).not.toBeInTheDocument();
  });
});
