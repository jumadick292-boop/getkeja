import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PestControlPage, { metadata } from "./page";

describe("Pest Control page", () => {
  it("uses Pest Control metadata and a single H1", () => {
    render(<PestControlPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Pest control services through Get Keja.",
    );
    expect(metadata.title).toBe("Pest control services | Get Keja");
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL ? "/services/pest-control" : undefined,
    );
  });

  it("lists provider-declared options and rejects outcome guarantees", () => {
    render(<PestControlPage />);
    expect(screen.getByText("Pest inspection")).toBeInTheDocument();
    expect(screen.getByText("Fumigation")).toBeInTheDocument();
    expect(screen.getByText("Preventive treatment")).toBeInTheDocument();
    expect(
      screen.getByText(/does not provide chemical dosage/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/pest elimination is guaranteed/i),
    ).not.toBeInTheDocument();
  });

  it("links only to existing public routes", () => {
    render(<PestControlPage />);
    const links = screen.getAllByRole("link");
    expect(
      links.every((link) =>
        ["/download", "/services"].includes(link.getAttribute("href") ?? ""),
      ),
    ).toBe(true);
  });
});
