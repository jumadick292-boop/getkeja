import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import FinishingRenovationPage, { metadata } from "./page";

describe("finishing and renovation services page", () => {
  it("uses a unique heading and metadata with canonical safeguards", () => {
    render(<FinishingRenovationPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Finishing and renovation requests through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Finishing and renovation services | Get Keja");
    expect(metadata.description).toMatch(
      /painting, roofing, flooring, tiling and decoration/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Finishing and renovation services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Finishing and renovation services | Get Keja",
    });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/finishing-renovation"
        : undefined,
    );
  });

  it("shows verified finishing categories and exact catalogue IDs", () => {
    render(<FinishingRenovationPage />);

    const categories = screen.getByRole("region", {
      name: "Painting and surface finishes catalogue examples",
    });
    for (const [name, id] of [
      ["Painting", "painting"],
      ["Tiling", "tiling"],
      ["Painting & Decoration", "painting_decoration"],
    ]) {
      expect(within(categories).getByText(name)).toBeInTheDocument();
      expect(within(categories).getByText(id)).toBeInTheDocument();
    }
    const building = screen.getByRole("region", {
      name: "Roofing and flooring catalogue examples",
    });
    expect(within(building).getByText("Roofing")).toBeInTheDocument();
    expect(within(building).getByText("roofing")).toBeInTheDocument();
    expect(within(building).getByText("Flooring")).toBeInTheDocument();
    expect(within(building).getByText("flooring")).toBeInTheDocument();
    expect(
      screen.getByText(
        /“Renovation” is an editorial grouping.*not a separate seeded catalogue category/i,
      ),
    ).toBeInTheDocument();
  });

  it("distinguishes dedicated Painting & Decoration intake from generic fallback", () => {
    render(<FinishingRenovationPage />);

    expect(
      screen.getByText(
        /Painting & Decoration has conditional fields for surface/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Painting, Roofing, Flooring and Tiling use the generic customer form fallback/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /optional details schemas.*do not establish that their fields appear in the customer app/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /a submitted request is not accepted work or a confirmed booking/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /after an accepted quotation, a provider may create a finishing job/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
  });

  it("uses native FAQs to qualify materials, timelines and work guarantees", () => {
    render(<FinishingRenovationPage />);

    expect(document.querySelectorAll("details")).toHaveLength(6);
    for (const question of [
      "Do painting, roofing, flooring and tiling use identical intake?",
      "Are materials, inspection or project dates included?",
      "Does Get Keja guarantee contractor qualifications or workmanship?",
    ]) {
      expect(
        screen.getByText(question, { selector: "summary" }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(/promise of a fixed price or timeline/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /every project includes a site visit, supplied materials/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        /fixed project dates are guaranteed|all projects include materials|licensed contractors are guaranteed|workmanship is guaranteed/i,
      ),
    ).not.toBeInTheDocument();
  });

  it("links only to existing informational routes and uses the local illustration", () => {
    render(<FinishingRenovationPage />);

    expect(
      screen.getByRole("img", {
        name: /illustration representing finishing work/i,
      }),
    ).toHaveAttribute("src", "/illustrations/service-finishing.svg");
    const links = screen.getAllByRole("link");
    expect(
      links.every((link) =>
        ["/services", "/download"].includes(link.getAttribute("href") ?? ""),
      ),
    ).toBe(true);
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });
});
