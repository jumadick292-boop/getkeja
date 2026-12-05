import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PlumbingElectricalPage, { metadata } from "./page";

describe("plumbing and electrical services page", () => {
  it("uses a unique heading and page metadata with canonical safeguards", () => {
    render(<PlumbingElectricalPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Plumbing and electrical requests through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Plumbing and electrical services | Get Keja");
    expect(metadata.description).toMatch(
      /plumbing and electrical request categories/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Plumbing and electrical services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Plumbing and electrical services | Get Keja",
    });
    expect(metadata.robots).toMatchObject({ index: true, follow: true });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/plumbing-electrical"
        : undefined,
    );
  });

  it("shows verified plumbing and electrical catalogue examples", () => {
    render(<PlumbingElectricalPage />);

    const categories = screen.getByRole("region", {
      name: "Distinct categories for different reported needs.",
    });
    for (const category of [
      "General plumbing",
      "Plumbing category labelled emergency",
      "General electrical work",
      "Electrical wiring and rewiring",
    ]) {
      expect(within(categories).getByText(category)).toBeInTheDocument();
    }
    expect(
      screen.getByText(
        /plumbing_general.*plumbing_emergency.*electrical_general.*electrical_wiring/i,
      ),
    ).toBeInTheDocument();
  });

  it("qualifies the request, quotation, emergency label and shared operations", () => {
    render(<PlumbingElectricalPage />);

    expect(screen.getByText(/not emergency dispatch/i)).toBeInTheDocument();
    expect(
      screen.getByText(/submitted request is not a confirmed booking/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /does not establish immediate dispatch, 24\/7 coverage/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /test exercises accepted-quotation job creation and lifecycle with a general plumbing example/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
  });

  it("provides accessible native FAQs and links only to existing public routes", () => {
    render(<PlumbingElectricalPage />);

    expect(document.querySelectorAll("details")).toHaveLength(6);
    expect(
      screen.getByText(
        "Does the plumbing emergency category provide urgent dispatch?",
        {
          selector: "summary",
        },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Does Get Keja verify trade licences or guarantee a repair?",
        {
          selector: "summary",
        },
      ),
    ).toBeInTheDocument();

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

  it("uses the local repair illustration without emergency or credential claims", () => {
    render(<PlumbingElectricalPage />);

    const image = screen.getByRole("img", {
      name: /illustration of home repair tools/i,
    });
    expect(image.getAttribute("src")).toBe(
      "/illustrations/service-maintenance.svg",
    );
    expect(
      screen.queryByText(
        /24\/7 emergency response is available|licensed electricians are guaranteed|insured work is guaranteed/i,
      ),
    ).not.toBeInTheDocument();
  });
});
