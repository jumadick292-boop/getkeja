import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DownloadLinks,
  MarketingFooter,
  MarketingHeader,
} from "./marketing-site";
import MarketingLayout from "../app/(marketing)/layout";

describe("public marketing navigation", () => {
  it("provides a skip link that targets the main content wrapper", () => {
    render(
      <MarketingLayout>
        <main>Page content</main>
      </MarketingLayout>,
    );

    const skipLink = screen.getByRole("link", {
      name: "Skip to main content",
    });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(document.querySelector("#main-content")).toBeInTheDocument();
  });

  it("keeps the public navigation separate from customer portals", () => {
    render(<MarketingHeader />);

    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute(
      "href",
      "/about",
    );
    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute(
      "href",
      "/how-it-works",
    );
    expect(
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name: "Services" }),
    ).toHaveAttribute("href", "/services");
    expect(
      screen.queryByText(/tenant portal|landlord portal|agent dashboard/i),
    ).not.toBeInTheDocument();
  });

  it("shows clear unavailable store destinations without fabricating download links", () => {
    render(<DownloadLinks />);

    expect(screen.getByText("Google Play")).toBeInTheDocument();
    expect(screen.getByText("App Store")).toBeInTheDocument();
    expect(screen.getAllByText("Link coming soon")).toHaveLength(2);
    expect(
      screen.queryByRole("link", { name: /Google Play|App Store/i }),
    ).not.toBeInTheDocument();
  });

  it("qualifies listed support email and omits the unverified help-centre link", () => {
    render(<MarketingFooter />);

    expect(
      screen.getByRole("link", { name: "support@getkeja.com" }),
    ).toHaveAttribute("href", "mailto:support@getkeja.com");
    expect(
      screen.getByText("Email monitoring not verified"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Services" })).toHaveAttribute(
      "href",
      "/services",
    );
    expect(
      screen.queryByRole("link", { name: "Help centre" }),
    ).not.toBeInTheDocument();
  });

  it("provides an accessible mobile navigation toggle", () => {
    render(<MarketingHeader />);

    const menuButton = screen.getByRole("button", { name: "Open navigation" });
    fireEvent.click(menuButton);
    expect(
      screen.getByRole("navigation", { name: "Mobile navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Close navigation" }),
    ).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open navigation" }),
    ).toHaveFocus();
  });

  it("closes mobile navigation after following the Services link", () => {
    render(<MarketingHeader />);

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Mobile navigation",
    });
    const servicesLink = within(mobileNavigation).getByRole("link", {
      name: "Services",
    });
    expect(servicesLink).toHaveAttribute("href", "/services");
    servicesLink.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(servicesLink);

    expect(
      screen.queryByRole("navigation", { name: "Mobile navigation" }),
    ).not.toBeInTheDocument();
  });
});
