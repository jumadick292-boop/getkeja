import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LandscapingGardeningPage, { metadata } from "./page";

describe("Landscaping and Gardening page", () => {
  it("uses distinct category metadata and a single H1", () => {
    render(<LandscapingGardeningPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Landscaping and gardening services through Get Keja.",
    );
    expect(metadata.title).toBe(
      "Landscaping and gardening services | Get Keja",
    );
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL
        ? "/services/landscaping-gardening"
        : undefined,
    );
  });

  it("distinguishes Gardening and Landscaping", () => {
    render(<LandscapingGardeningPage />);
    const gardening = screen.getByRole("region", {
      name: "Gardening category",
    });
    const landscaping = screen.getByRole("region", {
      name: "Landscaping category",
    });
    expect(within(gardening).getByText("Mowing")).toBeInTheDocument();
    expect(
      within(landscaping).getByText("Landscape setup"),
    ).toBeInTheDocument();
  });

  it("does not advertise unsupported automation or guaranteed results", () => {
    render(<LandscapingGardeningPage />);
    expect(screen.getByText(/No automated irrigation/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/guaranteed landscape result/i),
    ).not.toBeInTheDocument();
  });
});
