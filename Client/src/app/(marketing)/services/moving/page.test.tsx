import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import MovingServicesPage, { metadata } from "./page";

describe("moving services page", () => {
  it("uses a distinct heading and page metadata with the existing canonical safeguards", () => {
    render(<MovingServicesPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Moving services through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Moving services | Get Keja");
    expect(metadata.description).toMatch(/moving-related categories/i);
    expect(metadata.openGraph).toMatchObject({
      title: "Moving services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Moving services | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL ? "/services/moving" : undefined,
    );
  });

  it("shows only the moving catalogue examples supported by the seed", () => {
    render(<MovingServicesPage />);

    const categories = screen.getByRole("region", {
      name: "Examples in the seeded service catalogue.",
    });
    for (const category of [
      "Household moving",
      "Apartment moving",
      "Office moving",
      "Commercial moving",
      "Local moving",
      "Long-distance moving",
      "Furniture transport",
      "Appliance transport",
      "Packing and unpacking",
      "Loading and unloading",
    ]) {
      expect(within(categories).getByText(category)).toBeInTheDocument();
    }
    expect(
      within(categories).getByText(
        /not confirmation that each category is currently enabled/i,
      ),
    ).toBeInTheDocument();
  });

  it("limits the six-step intake to household moves and qualifies later operations", () => {
    render(<MovingServicesPage />);

    expect(
      screen.getByText(/six-step household moving wizard/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/moving_household/)).toHaveLength(2);
    expect(
      screen.getByText(/does not establish that every seeded moving category/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /after a quotation is accepted, a provider may create a moving job/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /older property-linked moving requests are a separate code path/i,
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
    render(<MovingServicesPage />);

    expect(document.querySelectorAll("details")).toHaveLength(6);
    expect(
      screen.getByText(
        "Does submitting a moving request reserve a mover or date?",
        { selector: "summary" },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a booking or confirmed appointment/i),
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

  it("uses an illustrative image and avoids unsupported booking promises", () => {
    render(<MovingServicesPage />);

    const image = screen.getByRole("img", {
      name: "Illustration of a moving box beside a home",
    });
    expect(image.getAttribute("src")).toBe("/illustrations/service-moving.svg");
    expect(
      screen.queryByText(
        /guaranteed transport|instant booking|24\/7 emergency/i,
      ),
    ).not.toBeInTheDocument();
  });
});
