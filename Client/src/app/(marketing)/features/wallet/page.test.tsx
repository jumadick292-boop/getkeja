import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import WalletFeaturePage, { metadata } from "./page";

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});

describe("public Get Keja Wallet page", () => {
  it("explains balances, supported funding, invoice eligibility, and activity", () => {
    render(<WalletFeaturePage />);

    expect(
      screen.getByRole("heading", {
        name: "Your money. Your Get Keja Wallet.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "M-Pesa STK Push" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Pesapal" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /not every rental, property, service, or marketplace invoice/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Pending" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Successful" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Unsuccessful" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/pending funds are not spendable available funds/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /does not combine balances or transfer wallet ownership/i,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText(/Paybill wallet funding supported/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Till wallet funding supported/i),
    ).not.toBeInTheDocument();
  });

  it("renders the four-step journey and the requested customer FAQs", () => {
    render(<WalletFeaturePage />);

    const steps = screen.getByRole("list", { name: "" });
    expect(within(steps).getByText("View your wallet")).toBeInTheDocument();
    expect(within(steps).getByText("Add money")).toBeInTheDocument();
    expect(
      within(steps).getByText("Pay an eligible invoice"),
    ).toBeInTheDocument();
    expect(within(steps).getByText("Track activity")).toBeInTheDocument();

    for (const question of [
      "How do I add money?",
      "Which funding methods are supported?",
      "Why is my payment pending?",
      "What happens if funding fails?",
      "Can I pay any invoice?",
      "What if my available balance is too low?",
      "Can I use pending funds to pay an invoice?",
      "Does switching roles combine wallet balances?",
      "How can I get help?",
    ]) {
      expect(screen.getByText(question)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Contact page" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });

  it("uses the shared verified download and public-feature destinations", () => {
    render(<WalletFeaturePage />);

    expect(
      screen.getByRole("link", { name: /explore get keja/i }),
    ).toHaveAttribute("href", "/features");
    expect(
      screen.getAllByRole("link", { name: /app download information/i })[0],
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
    expect(
      screen.getByRole("img", {
        name: /illustrative wallet concept.*not an app screenshot/i,
      }),
    ).toBeInTheDocument();
  });

  it("provides unique indexable metadata with canonical and social tags", () => {
    expect(metadata).toMatchObject({
      title: "Get Keja Wallet | Get Keja",
      description: expect.stringMatching(
        /Get Keja Wallet in Kenya.*M-Pesa STK.*Pesapal/i,
      ),
      robots: { index: true, follow: true },
      openGraph: {
        type: "website",
        siteName: "Get Keja",
        title: "Get Keja Wallet | Get Keja",
      },
      twitter: {
        card: "summary",
        title: "Get Keja Wallet | Get Keja",
      },
    });
    expect(metadata.alternates?.canonical).toBe(
      process.env.NEXT_PUBLIC_SITE_URL ? "/features/wallet" : undefined,
    );
  });
});
