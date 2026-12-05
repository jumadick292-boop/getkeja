import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HowItWorksPage from "./page";

describe("public how-it-works page", () => {
  it("explains the mobile-first boundary and property seeker journey", () => {
    render(<HowItWorksPage />);

    expect(
      screen.getByRole("heading", {
        name: "Different journeys, clear next steps.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /property and home-service workflows happen in the mobile app/i,
      ),
    ).toBeInTheDocument();
    const seekerSection = document.getElementById("property-seekers");
    expect(seekerSection).not.toBeNull();
    const seekerSteps = within(seekerSection as HTMLElement).getAllByRole(
      "listitem",
    );
    expect(seekerSteps).toHaveLength(6);
    for (const step of [
      "Open Get Keja on mobile",
      "Explore published listings",
      "Refine your search",
      "Save or compare options",
      "Enquire or request a viewing",
      "Follow up in the app",
    ]) {
      expect(
        within(seekerSection as HTMLElement).getByRole("heading", {
          name: step,
        }),
      ).toBeInTheDocument();
    }
  });

  it("explains property-team access and assignment qualifications", () => {
    render(<HowItWorksPage />);

    const teamsSection = document.getElementById("property-teams");
    expect(teamsSection).not.toBeNull();
    expect(
      within(teamsSection as HTMLElement).getAllByRole("listitem"),
    ).toHaveLength(4);
    expect(
      screen.getByText(
        /agent and caretaker activity depends on assigned responsibilities and access/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /onboarding, profile, verification, permission, or assignment requirements/i,
      ),
    ).toBeInTheDocument();
  });

  it("describes service requests and explicitly avoids availability promises", () => {
    render(<HowItWorksPage />);

    const serviceSection = document.getElementById("service-requests");
    expect(serviceSection).not.toBeNull();
    expect(
      within(serviceSection as HTMLElement).getAllByRole("listitem"),
    ).toHaveLength(6);
    expect(
      screen.getByRole("heading", {
        name: "Wait for an eligible provider response",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /provider responses, quotations, approvals, visits, and service fulfilment depend on the relevant participants and availability/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /submitting a request does not guarantee provider availability or acceptance/i,
      ),
    ).toBeInTheDocument();
  });

  it("uses local illustrations and links only to existing public routes", () => {
    render(<HowItWorksPage />);

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(3);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.startsWith("/illustrations/"),
      ),
    ).toBe(true);
    expect(
      screen.getByRole("link", { name: /explore app features/i }),
    ).toHaveAttribute("href", "/features");
    expect(screen.getByRole("link", { name: /faqs/i })).toHaveAttribute(
      "href",
      "/faq",
    );
    expect(
      screen.getAllByRole("link", { name: /app information/i })[0],
    ).toHaveAttribute("href", "/download");
    expect(
      screen
        .getAllByRole("link")
        .every(
          (link) =>
            !/\/(admin|moderator|login|dashboard)(\/|$)/i.test(
              link.getAttribute("href") ?? "",
            ),
        ),
    ).toBe(true);
  });
});
