import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import TechnicalInstallationPage, { metadata } from "./page";

describe("technical installation services page", () => {
  it("uses a unique heading and metadata with canonical safeguards", () => {
    render(<TechnicalInstallationPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Technical installation requests through Get Keja.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.title).toBe("Technical installation services | Get Keja");
    expect(metadata.description).toMatch(
      /Wi-Fi, internet, solar, TV and CCTV/i,
    );
    expect(metadata.openGraph).toMatchObject({
      title: "Technical installation services | Get Keja",
      description: metadata.description,
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary",
      title: "Technical installation services | Get Keja",
    });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/technical-installation"
        : undefined,
    );
  });

  it("shows only verified technical-installation catalogue examples and IDs", () => {
    render(<TechnicalInstallationPage />);

    const categories = screen.getByRole("region", {
      name: "Connectivity catalogue examples",
    });
    for (const [name, id] of [
      ["Wi-Fi Installation & Configuration", "wifi_installation"],
      ["Internet Installation & Connectivity", "internet_installation"],
    ]) {
      expect(within(categories).getByText(name)).toBeInTheDocument();
      expect(within(categories).getByText(id)).toBeInTheDocument();
    }

    const solar = screen.getByRole("region", {
      name: "Solar catalogue examples",
    });
    expect(
      within(solar).getByText("Solar Installation & Maintenance"),
    ).toBeInTheDocument();
    expect(within(solar).getByText("solar_installation")).toBeInTheDocument();
    const tvCctv = screen.getByRole("region", {
      name: "TV and CCTV catalogue examples",
    });
    expect(
      within(tvCctv).getByText("TV Installation & Mounting"),
    ).toBeInTheDocument();
    expect(within(tvCctv).getByText("tv_installation")).toBeInTheDocument();
    expect(
      within(tvCctv).getByText("CCTV & Security Camera Installation"),
    ).toBeInTheDocument();
    expect(within(tvCctv).getByText("cctv_installation")).toBeInTheDocument();
  });

  it("distinguishes conditional intake branches and quote-linked operations", () => {
    render(<TechnicalInstallationPage />);

    expect(
      screen.getByText(
        /Wi-Fi and internet are distinct categories that share conditional fields/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Solar has a separate conditional section/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /additional fields are optional and appear only in their corresponding form branches/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not a confirmed installation/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /after a quotation is accepted, a provider may create an installation job/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      ),
    ).toBeInTheDocument();
  });

  it("includes native FAQs and avoids unsupported installation promises", () => {
    render(<TechnicalInstallationPage />);

    expect(document.querySelectorAll("details")).toHaveLength(7);
    for (const question of [
      "Does Get Keja provide internet service?",
      "Does a solar request include equipment or approvals?",
      "Does submitting an installation request book a technician?",
    ]) {
      expect(
        screen.getByText(question, { selector: "summary" }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(
        /does not mean Get Keja is an internet service provider or guarantee an internet connection/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        /same-day installation is guaranteed|certified technicians are guaranteed|nationwide coverage is available|warranties are included/i,
      ),
    ).not.toBeInTheDocument();
  });

  it("links only to existing informational routes and uses the local illustration", () => {
    render(<TechnicalInstallationPage />);

    expect(
      screen.getByRole("img", {
        name: /illustration representing technical installation/i,
      }),
    ).toHaveAttribute("src", "/illustrations/service-installation.svg");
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
