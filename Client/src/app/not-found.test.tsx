import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "./not-found";

describe("public not-found page", () => {
  it("shows a clear public error and links to the homepage and download page", () => {
    render(<NotFound />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "We couldn’t find that page.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /go to the homepage/i }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: "App download information" }),
    ).toHaveAttribute("href", "/download");
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", "#main-content");
    expect(document.querySelector("main#main-content")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });
});
