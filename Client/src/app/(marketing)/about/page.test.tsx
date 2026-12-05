import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AboutPage from "./page";

describe("public about page", () => {
  it("explains the platform purpose and mobile-app boundary", () => {
    render(<AboutPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Making property journeys easier to navigate.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /customer and provider workflows happen in the get keja mobile app/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Make the next step easier to find.",
      }),
    ).toBeInTheDocument();
  });

  it("covers the three platform pillars and qualified audiences", () => {
    render(<AboutPage />);

    for (const heading of [
      "Property discovery",
      "Property management",
      "Home-service requests",
      "People looking for rental property",
      "Property owners and eligible managers",
      "Agents and caretakers",
      "Home-service providers",
    ]) {
      expect(
        screen.getByRole("heading", { name: heading }),
      ).toBeInTheDocument();
    }

    expect(
      screen.getByText(
        /assigned workflows.*independent dashboard or identical permissions/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/eligible providers may respond with a quotation/i),
    ).toBeInTheDocument();
  });

  it("presents product design principles and public next steps", () => {
    render(<AboutPage />);

    for (const principle of [
      "Clear information",
      "Practical workflows",
      "User choice",
      "Appropriate access",
      "Responsible expectations",
    ]) {
      expect(
        screen.getByRole("heading", { name: principle }),
      ).toBeInTheDocument();
    }

    expect(
      screen
        .getAllByRole("link", { name: /explore features/i })
        .some((link) => link.getAttribute("href") === "/features"),
    ).toBe(true);
    expect(
      screen
        .getAllByRole("link", { name: /how it works/i })
        .some((link) => link.getAttribute("href") === "/how-it-works"),
    ).toBe(true);
    expect(
      screen
        .getAllByRole("link", { name: /get the app/i })
        .some((link) => link.getAttribute("href") === "/download"),
    ).toBe(true);
  });

  it("uses accessible local illustrations and avoids internal portal links", () => {
    render(<AboutPage />);

    const images = screen.getAllByRole("img");
    expect(images.length).toBeGreaterThanOrEqual(4);
    expect(images.every((image) => image.getAttribute("alt")?.trim())).toBe(
      true,
    );
    expect(
      images.every((image) =>
        image.getAttribute("src")?.startsWith("/illustrations/"),
      ),
    ).toBe(true);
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
