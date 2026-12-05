import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ServicesPage, { metadata } from "./page";

describe("public services page", () => {
  it("explains the mobile service request marketplace and links to existing public routes", () => {
    render(<ServicesPage />);

    expect(
      screen.getByRole("heading", { name: "Home services through Get Keja." }),
    ).toBeInTheDocument();
    const appLinks = screen.getAllByRole("link", {
      name: /see app availability/i,
    });
    expect(appLinks).toHaveLength(2);
    expect(
      appLinks.every((link) => link.getAttribute("href") === "/download"),
    ).toBe(true);
    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
  });

  it("describes the request sequence and clearly states that requests are not bookings", () => {
    render(<ServicesPage />);

    const workflow = screen.getByRole("region", {
      name: "Start with what you need. Next steps can vary.",
    });
    for (const step of [
      "Browse available categories",
      "Describe what you need",
      "Submit a request",
      "A provider may respond",
      "Continue where supported",
    ]) {
      expect(
        within(workflow).getByRole("heading", { name: step }),
      ).toBeInTheDocument();
    }

    expect(
      within(workflow).getByText(/not a confirmed booking/i),
    ).toBeInTheDocument();
  });

  it("presents all ten qualified service families and the exact availability statement", () => {
    render(<ServicesPage />);

    const families = screen.getByRole("region", {
      name: /explore the kinds of service needs represented in get keja/i,
    });
    const destinations = {
      "Moving and relocation": "/services/moving",
      "Waste collection": "/services/waste-collection",
      "Laundry and textile care": "/services/laundry",
      "Cleaning and property care": "/services/cleaning-property-care",
      "Pest control": "/services/pest-control",
      "Landscaping and gardening": "/services/landscaping-gardening",
      "Plumbing and electrical": "/services/plumbing-electrical",
      "Home maintenance and repairs": "/services/home-maintenance",
      "Technical installation": "/services/technical-installation",
      "Finishing and renovation": "/services/finishing-renovation",
    };

    for (const [family, href] of Object.entries(destinations)) {
      expect(
        within(families).getByRole("heading", { name: family }),
      ).toBeInTheDocument();
      expect(
        within(families).getByRole("link", {
          name: `Explore ${family} services`,
        }),
      ).toHaveAttribute("href", href);
    }

    for (const link of families.querySelectorAll(".services-hub-family-link")) {
      expect(link.querySelector("a, button, [tabindex]")).toBeNull();
    }

    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
    expect(
      within(families).getByText(
        /may vary by release and current service coverage/i,
      ),
    ).toBeInTheDocument();
  });

  it("includes the six general FAQs and keeps request management in the mobile app", () => {
    render(<ServicesPage />);

    const faq = screen.getByRole("region", {
      name: "What to know before you start.",
    });
    for (const question of [
      "How do service requests work?",
      "Does submitting a request guarantee a provider?",
      "Is a request the same as a booking?",
      "Can I receive a quotation?",
      "Are all service categories available everywhere?",
      "Where do I manage my request?",
    ]) {
      expect(
        within(faq).getByText(question, { selector: "summary" }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /does not provide a service-request form.*online booking.*customer or provider portal/i,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("uses accessible local illustrations and does not fabricate store links", () => {
    render(<ServicesPage />);

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(10);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.startsWith("/illustrations/"),
      ),
    ).toBe(true);
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
  });

  it("uses unique public metadata with the existing canonical safeguards", () => {
    expect(metadata.title).toBe("Home services | Get Keja");
    expect(metadata.description).toMatch(
      /mobile app supports home-service requests/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Home services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Home services | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL ? "/services" : undefined,
    );
  });
});
