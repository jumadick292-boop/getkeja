"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, House, Menu, X } from "lucide-react";

const publicLinks = [
  { href: "/about", label: "About" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/features", label: "Features" },
  { href: "/services", label: "Services" },
  { href: "/faq", label: "FAQs" },
];

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      href="/"
      className={`brand-lockup ${inverse ? "brand-inverse" : ""}`}
      aria-label="Get Keja home"
    >
      <span className="brand-symbol">
        <House aria-hidden="true" size={20} strokeWidth={2.2} />
      </span>
      <span className="brand-wordmark">
        Get <strong>Keja</strong>
      </span>
    </Link>
  );
}

export function MarketingHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <header className="marketing-header">
      <div className="marketing-header-inner">
        <Brand />
        <nav className="marketing-nav" aria-label="Main navigation">
          {publicLinks.map((link) => (
            <Link href={link.href} key={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <Link
          className="button button-primary header-download"
          href="/download"
        >
          Get the app <ArrowRight aria-hidden="true" size={15} />
        </Link>
        <button
          ref={menuButtonRef}
          type="button"
          className="mobile-menu-toggle"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="mobile-marketing-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
      {menuOpen && (
        <nav
          id="mobile-marketing-navigation"
          className="mobile-marketing-nav"
          aria-label="Mobile navigation"
        >
          {publicLinks.map((link) => (
            <Link
              href={link.href}
              key={link.href}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link href="/contact" onClick={() => setMenuOpen(false)}>
            Contact
          </Link>
          <Link
            className="mobile-nav-cta"
            href="/download"
            onClick={() => setMenuOpen(false)}
          >
            Get the app <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </nav>
      )}
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="marketing-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Brand inverse />
          <p>
            A mobile experience for discovering homes, managing property and
            connecting with home services.
          </p>
        </div>
        <div className="footer-column">
          <h2>Explore</h2>
          <Link href="/about">About Get Keja</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/features">Features</Link>
          <Link href="/services">Services</Link>
          <Link href="/faq">Frequently asked questions</Link>
        </div>
        <div className="footer-column">
          <h2>Get in touch</h2>
          <Link href="/contact">Contact</Link>
          <a href="mailto:support@getkeja.com">support@getkeja.com</a>
          <span className="footer-contact-note">
            Email monitoring not verified
          </span>
        </div>
        <div className="footer-column">
          <h2>Legal</h2>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </div>
      <div className="footer-bottom">
        <span>Get Keja</span>
        <span>Property and home services in one mobile app.</span>
      </div>
    </footer>
  );
}

export function DownloadLinks({
  variant = "light",
}: {
  variant?: "light" | "dark";
}) {
  return (
    <div className={`download-links download-links-${variant}`}>
      <div className="store-placeholder" aria-disabled="true">
        <span className="store-placeholder-mark" aria-hidden="true">
          G
        </span>
        <span>
          <small>Google Play</small>
          <strong>Link coming soon</strong>
        </span>
      </div>
      <div className="store-placeholder" aria-disabled="true">
        <span className="store-placeholder-mark store-apple" aria-hidden="true">
          A
        </span>
        <span>
          <small>App Store</small>
          <strong>Link coming soon</strong>
        </span>
      </div>
      <p className="download-note">
        Official app store destinations have not been published yet.
      </p>
    </div>
  );
}

export function InfoPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <>
      <section className="content-hero" aria-labelledby="content-hero-title">
        <div className="content-hero-inner">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="content-hero-title">{title}</h1>
          <p>{intro}</p>
        </div>
      </section>
      <main className="content-main">{children}</main>
      <section
        className="content-download"
        aria-labelledby="content-download-title"
      >
        <div>
          <p className="eyebrow eyebrow-light">Continue on mobile</p>
          <h2 id="content-download-title">Take the next step with Get Keja.</h2>
          <p>Official store links will be added when they are available.</p>
        </div>
        <Link className="button button-light" href="/download">
          App download information <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </>
  );
}
