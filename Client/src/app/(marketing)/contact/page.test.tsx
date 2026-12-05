import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ContactPage from "./page";

describe("public contact page", () => {
  it("explains support channels with clear verification qualifications", () => {
    render(<ContactPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "How can we point you in the right direction?",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /contact monitoring and response times have not been verified/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /compose an email/i }),
    ).toHaveAttribute("href", "mailto:support@getkeja.com");
    expect(
      screen.getByText(
        /whether it is monitored or able to receive messages has not been confirmed/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not presenting it as an active support link/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /help centre/i }),
    ).not.toBeInTheDocument();
  });

  it("gives safe app support guidance and public information links", () => {
    render(<ContactPage />);

    expect(
      screen.getByText(
        /do not send passwords, one-time codes, payment-card information/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /read the faqs/i }),
    ).toHaveAttribute("href", "/faq");
    expect(
      screen.getByRole("link", { name: /explore features/i }),
    ).toHaveAttribute("href", "/features");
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
