import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CleaningPropertyCarePage, { metadata } from "./page";

describe("cleaning and property care page", () => {
  it("uses a unique heading and page metadata with the existing canonical safeguards", () => {
    render(<CleaningPropertyCarePage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Cleaning and property care through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Cleaning and property care | Get Keja");
    expect(metadata.description).toMatch(/home, deep and office cleaning/i);
    expect(metadata.openGraph).toMatchObject({
      title: "Cleaning and property care | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Cleaning and property care | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/cleaning-property-care"
        : undefined,
    );
  });

  it("lists the seeded cleaning, pest-control and grounds-care categories separately", () => {
    render(<CleaningPropertyCarePage />);

    for (const label of [
      "Cleaning catalogue examples",
      "Pest control catalogue examples",
      "Gardening and landscaping catalogue examples",
    ]) {
      expect(screen.getByRole("region", { name: label })).toBeInTheDocument();
    }

    const cleaning = screen.getByRole("region", {
      name: "Cleaning catalogue examples",
    });
    for (const category of [
      "Home cleaning",
      "Deep cleaning",
      "Office cleaning",
    ]) {
      expect(within(cleaning).getByText(category)).toBeInTheDocument();
    }
    expect(
      within(
        screen.getByRole("region", { name: "Pest control catalogue examples" }),
      ).getAllByText("Pest control"),
    ).toHaveLength(2);
    const grounds = screen.getByRole("region", {
      name: "Gardening and landscaping catalogue examples",
    });
    expect(within(grounds).getByText("Gardening")).toBeInTheDocument();
    expect(within(grounds).getByText("Landscaping")).toBeInTheDocument();
  });

  it("describes generic requests and qualifies the shared source workflow", () => {
    render(<CleaningPropertyCarePage />);

    expect(
      screen.getAllByText(/not a confirmed booking/i).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(
        /shared marketplace request form for category selection and a description/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /integration tests exercise accepted-quotation job creation and lifecycle with a Home cleaning example/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /do not prove each category has a separate tested workflow or is live in production/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
  });

  it("uses native FAQ disclosures to reject unsupported claims", () => {
    render(<CleaningPropertyCarePage />);

    expect(document.querySelectorAll("details")).toHaveLength(7);
    for (const question of [
      "Are pest-control providers licensed or treatments guaranteed?",
      "Are supplies, recurring visits or grounds-care results guaranteed?",
    ]) {
      expect(
        screen.getByText(question, { selector: "summary" }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(
        /do not verify licensing, chemical-safety certification, treatment suitability, or pest elimination/i,
      ),
    ).toBeInTheDocument();
  });

  it("links only to existing public routes and uses an appropriately qualified illustration", () => {
    render(<CleaningPropertyCarePage />);

    const image = screen.getByRole("img", {
      name: /illustration representing cleaning; it does not depict pest treatment or grounds work/i,
    });
    expect(image.getAttribute("src")).toBe(
      "/illustrations/service-cleaning.svg",
    );

    const links = screen.getAllByRole("link");
    expect(
      links.every((link) =>
        [
          "/services",
          "/download",
          "/services/pest-control",
          "/services/landscaping-gardening",
        ].includes(link.getAttribute("href") ?? ""),
      ),
    ).toBe(true);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /google play|app store/i }),
    ).not.toBeInTheDocument();
  });
});
