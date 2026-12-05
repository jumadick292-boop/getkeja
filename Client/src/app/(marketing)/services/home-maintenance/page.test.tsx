import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomeMaintenancePage, { metadata } from "./page";

describe("home maintenance services page", () => {
  it("uses a unique heading and page metadata with canonical safeguards", () => {
    render(<HomeMaintenancePage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Home maintenance requests through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Home maintenance and repairs | Get Keja");
    expect(metadata.description).toMatch(
      /HVAC, carpentry, appliance-repair and handyman/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Home maintenance and repairs | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Home maintenance and repairs | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/home-maintenance"
        : undefined,
    );
  });

  it("shows verified HVAC, carpentry, appliance and handyman categories", () => {
    render(<HomeMaintenancePage />);

    const categories = screen.getByRole("region", {
      name: "Different categories for different repair needs.",
    });
    for (const category of [
      "HVAC service",
      "Carpentry",
      "Appliance repair",
      "Handyman",
    ]) {
      expect(within(categories).getByText(category)).toBeInTheDocument();
    }
  });

  it("qualifies category-specific details and conditional operations", () => {
    render(<HomeMaintenancePage />);

    expect(
      screen.getByText(
        /reviewed customer app form uses a generic fallback for these categories/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /do not assume every optional field is currently presented/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /integration test exercises job creation and lifecycle with a general plumbing request, not each category independently/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /after a quotation is accepted, a provider may create a job/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
  });

  it("includes native FAQs that reject unsupported claims", () => {
    render(<HomeMaintenancePage />);

    expect(document.querySelectorAll("details")).toHaveLength(7);
    for (const question of [
      "Does an HVAC request cover every installation, repair or maintenance need?",
      "Does appliance repair cover every appliance or brand?",
      "Are same-day repairs, parts, qualifications or warranties guaranteed?",
    ]) {
      expect(
        screen.getByText(question, { selector: "summary" }),
      ).toBeInTheDocument();
    }
    const guaranteeFaq = screen
      .getByText(
        "Are same-day repairs, parts, qualifications or warranties guaranteed?",
        { selector: "summary" },
      )
      .closest("details");
    expect(guaranteeFaq).toHaveTextContent(
      /does not establish a same-day appointment, parts availability/i,
    );
  });

  it("links only to existing public routes and uses the local maintenance illustration", () => {
    render(<HomeMaintenancePage />);

    const image = screen.getByRole("img", {
      name: /illustration representing home maintenance/i,
    });
    expect(image.getAttribute("src")).toBe(
      "/illustrations/service-home-maintenance.svg",
    );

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
