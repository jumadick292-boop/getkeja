import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LaundryServicesPage, { metadata } from "./page";

describe("laundry services page", () => {
  it("uses a unique heading and page metadata with the existing canonical safeguards", () => {
    render(<LaundryServicesPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Laundry services through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Laundry services | Get Keja");
    expect(metadata.description).toMatch(
      /prepare a request.*quotation differs from a later laundry order/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Laundry services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Laundry services | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL ? "/services/laundry" : undefined,
    );
  });

  it("shows every distinct seeded laundry category without merging overlapping labels", () => {
    render(<LaundryServicesPage />);

    const categories = screen.getByRole("region", {
      name: "Choose the category that best describes the need.",
    });
    const categoryLabels = {
      laundry_washing: "Washing",
      laundry_drying: "Drying",
      laundry_ironing: "Ironing",
      laundry_folding: "Folding",
      laundry_wash_fold: "Wash & Fold",
      laundry_iron_only: "Ironing & Pressing",
      laundry_household: "Household laundry",
      laundry_commercial: "Commercial laundry",
      laundry_bedding: "Bedding and linen",
      laundry_textile: "Household Textiles",
      laundry_dry_cleaning: "Dry cleaning",
      laundry_dry_clean: "Dry Cleaning",
      laundry_pickup_delivery: "Pickup and delivery",
    };
    const categoryIds = Object.keys(categoryLabels);
    const renderedIds = [
      ...categories.querySelectorAll("[data-category-id]"),
    ].map((item) => item.getAttribute("data-category-id"));
    expect(renderedIds).toHaveLength(13);
    expect(new Set(renderedIds)).toEqual(new Set(categoryIds));

    for (const [id, label] of Object.entries(categoryLabels)) {
      const category = categories.querySelector(`[data-category-id="${id}"]`);
      expect(category?.textContent).toContain(label);
    }

    expect(
      within(categories).getByText(
        /two dry-cleaning labels are separate seeded entries/i,
      ),
    ).toBeInTheDocument();
  });

  it("explains practical request details and separates requests, quotations, and orders", () => {
    render(<LaundryServicesPage />);

    expect(
      screen.getByText(/does not show a laundry-specific detail branch/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /explain the items and the kind of care you are asking about/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /older laundry-request path that is separate from the unified marketplace request-and-quotation flow/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /a quotation must be accepted before a provider can create the separate laundry order/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/do not establish current release status/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", {
        name: "Describe the items and the kind of request.",
      }),
    ).toBeInTheDocument();
  });

  it("includes native FAQ disclosures and useful related service links", () => {
    render(<LaundryServicesPage />);

    expect(document.querySelectorAll("details")).toHaveLength(8);
    expect(
      screen.getByText("Why are there two dry-cleaning entries?", {
        selector: "summary",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("What should I describe in a laundry request?", {
        selector: "summary",
      }),
    ).toBeInTheDocument();

    const links = screen.getAllByRole("link");
    const allowedDestinations = [
      "/services",
      "/download",
      "/services/cleaning-property-care",
      "/how-it-works",
      "/faq",
    ];
    expect(
      links.every((link) =>
        allowedDestinations.includes(link.getAttribute("href") ?? ""),
      ),
    ).toBe(true);
    expect(
      screen.getByRole("link", { name: /cleaning and property care/i }),
    ).toHaveAttribute("href", "/services/cleaning-property-care");
    const appInformationLinks = screen.getAllByRole("link", {
      name: /see app availability/i,
    });
    expect(appInformationLinks).toHaveLength(2);
    expect(
      appInformationLinks.every(
        (link) => link.getAttribute("href") === "/download",
      ),
    ).toBe(true);
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("uses the relevant existing laundry illustration and makes no service guarantees", () => {
    render(<LaundryServicesPage />);

    const image = screen.getByRole("img", {
      name: "Illustration representing laundry care, not a mobile app screen",
    });
    expect(image.getAttribute("src")).toBe(
      "/illustrations/service-laundry.svg",
    );
    expect(
      screen.queryByText(
        /guaranteed (pickup|delivery|turnaround|provider|service)|certified laundry provider|fixed laundry price/i,
      ),
    ).not.toBeInTheDocument();
  });
});
