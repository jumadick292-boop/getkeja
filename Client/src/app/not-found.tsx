import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, House } from "lucide-react";
import { MarketingFooter, MarketingHeader } from "@/components/marketing-site";

export const metadata: Metadata = {
  title: "Page not found | Get Keja",
  description: "The page you requested could not be found.",
  openGraph: {
    type: "website",
    siteName: "Get Keja",
    title: "Page not found | Get Keja",
    description: "The page you requested could not be found.",
  },
  twitter: {
    card: "summary",
    title: "Page not found | Get Keja",
    description: "The page you requested could not be found.",
  },
};

export default function NotFound() {
  return (
    <div className="marketing-site">
      <a className="marketing-skip-link" href="#main-content">
        Skip to main content
      </a>
      <MarketingHeader />
      <main className="public-not-found" id="main-content" tabIndex={-1}>
        <section className="public-not-found-hero">
          <span className="public-not-found-icon" aria-hidden="true">
            <House size={24} />
          </span>
          <p className="eyebrow">Page not found</p>
          <h1>We couldn’t find that page.</h1>
          <p>
            The address may be outdated, or the page may have moved. You can
            return to the Get Keja homepage or read about app availability.
          </p>
          <div className="public-not-found-actions">
            <Link className="button button-primary" href="/">
              Go to the homepage <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              className="button public-not-found-secondary"
              href="/download"
            >
              App download information
            </Link>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
