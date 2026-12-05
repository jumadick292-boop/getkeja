import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  Compass,
  House,
  MessageCircle,
  Shield,
  Users,
  Wrench,
} from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "About Get Keja",
  "Learn about Get Keja, a mobile platform for property discovery, property workflows, and home-service requests.",
  "/about",
);

const pillars = [
  {
    title: "Property discovery",
    description:
      "Explore published listings, review available details, save and compare options, and take supported next steps in the app.",
    image: "/illustrations/property-search.svg",
    alt: "Illustration of property search, a home, and a map pin",
    icon: House,
  },
  {
    title: "Property management",
    description:
      "Eligible property owners and managers can work with listings, enquiries, viewings, and supported rental workflows according to their access.",
    image: "/illustrations/property-management.svg",
    alt: "Illustration of a home and property-management checklist",
    icon: Building2,
  },
  {
    title: "Home-service requests",
    description:
      "Explore service categories, describe what you need, and submit a request. Eligible providers may respond with a quotation.",
    image: "/illustrations/service-maintenance.svg",
    alt: "Illustration of home repair tools beside a house",
    icon: Wrench,
  },
];

const audiences = [
  {
    title: "People looking for rental property",
    description:
      "Explore listings and use supported tools to organize your property search.",
    icon: House,
  },
  {
    title: "Property owners and eligible managers",
    description:
      "Manage permitted property information and take part in supported property workflows.",
    icon: Building2,
  },
  {
    title: "Agents and caretakers",
    description:
      "Participate in relevant property activity within assigned responsibilities and account permissions.",
    icon: Users,
  },
  {
    title: "Home-service providers",
    description:
      "Eligible providers may review applicable requests and submit quotations, subject to onboarding and approval requirements.",
    icon: Wrench,
  },
];

const principles = [
  {
    title: "Clear information",
    description:
      "Help people understand the details available to them before they decide what to do next.",
    icon: Compass,
  },
  {
    title: "Practical workflows",
    description:
      "Keep property and service-related steps connected to the app workflows that support them.",
    icon: Check,
  },
  {
    title: "User choice",
    description:
      "Give people ways to explore options and make their own informed decisions.",
    icon: Users,
  },
  {
    title: "Appropriate access",
    description:
      "Property activity depends on the role, permissions, eligibility, and assignments that apply.",
    icon: Shield,
  },
  {
    title: "Responsible expectations",
    description:
      "Make clear that provider responses and service availability depend on current coverage and participants.",
    icon: MessageCircle,
  },
];

export default function AboutPage() {
  return (
    <InfoPage
      eyebrow="About Get Keja"
      title="Making property journeys easier to navigate."
      intro="Get Keja brings property discovery, property-related workflows, and home-service requests together in one mobile platform."
    >
      <div className="p3c-page p3c-about">
        <div className="p3c-mobile-note">
          <span>
            <House size={18} aria-hidden="true" />
          </span>
          <p>
            This website introduces the platform. Customer and provider
            workflows happen in the Get Keja mobile app.
          </p>
          <Link href="/features" className="p3c-link">
            Explore the features <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <section className="p3c-purpose" aria-labelledby="about-purpose-title">
          <div className="p3c-purpose-copy">
            <p className="p3c-eyebrow">Our purpose</p>
            <h2 id="about-purpose-title">Make the next step easier to find.</h2>
            <p>
              Property discovery can mean piecing together information and
              conversations. Owners and managers need ways to organize property
              activity. And people looking for home services need a
              straightforward way to describe and submit a request.
            </p>
            <p>
              Get Keja is designed to bring these interactions into practical
              mobile workflows, helping people navigate their options without
              promising a particular response or outcome.
            </p>
            <Link href="/how-it-works" className="p3c-link">
              See how it works <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="p3c-purpose-art">
            <Image
              src="/illustrations/property-connect.svg"
              alt="Illustration of a conversation and follow-up checklist"
              fill
              sizes="(max-width: 760px) 100vw, 45vw"
            />
            <span className="p3c-art-caption">
              Property and service workflows in the mobile app
            </span>
          </div>
        </section>

        <section className="p3c-section" aria-labelledby="about-pillars-title">
          <div className="p3c-section-heading">
            <p className="p3c-eyebrow">One platform, connected needs</p>
            <h2 id="about-pillars-title">What Get Keja brings together.</h2>
            <p>
              Three parts of the platform support different property and home
              journeys in the mobile app.
            </p>
          </div>
          <div className="p3c-pillar-grid">
            {pillars.map(({ title, description, image, alt, icon: Icon }) => (
              <article className="p3c-pillar-card" key={title}>
                <div className="p3c-pillar-art">
                  <Image
                    src={image}
                    alt={alt}
                    fill
                    sizes="(max-width: 680px) 100vw, 30vw"
                  />
                </div>
                <div className="p3c-pillar-copy">
                  <span className="p3c-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <Link href="/features" className="p3c-link">
                    Explore features <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          className="p3c-audience-section"
          aria-labelledby="about-audience-title"
        >
          <div className="p3c-section-heading">
            <p className="p3c-eyebrow">Who the platform serves</p>
            <h2 id="about-audience-title">
              Different roles, relevant workflows.
            </h2>
            <p>
              Access and available steps vary by account, role, eligibility, and
              the workflow involved.
            </p>
          </div>
          <div className="p3c-audience-grid">
            {audiences.map(({ title, description, icon: Icon }) => (
              <article className="p3c-audience-card" key={title}>
                <span className="p3c-icon">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
          <p className="p3c-role-caveat">
            Agents and caretakers participate in assigned workflows; the
            platform does not imply an independent dashboard or identical
            permissions for every role. Provider participation depends on
            applicable onboarding and eligibility requirements.
          </p>
        </section>

        <section
          className="p3c-section"
          aria-labelledby="about-principles-title"
        >
          <div className="p3c-section-heading">
            <p className="p3c-eyebrow">How we approach the product</p>
            <h2 id="about-principles-title">Product design principles.</h2>
            <p>
              These principles describe how the platform is intended to support
              useful, informed interactions.
            </p>
          </div>
          <ul className="p3c-principle-list">
            {principles.map(({ title, description, icon: Icon }) => (
              <li key={title}>
                <span className="p3c-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="p3c-closing" aria-labelledby="about-closing-title">
          <div>
            <p className="p3c-eyebrow">Continue exploring</p>
            <h2 id="about-closing-title">
              Learn more about what you can do with Get Keja.
            </h2>
          </div>
          <div className="p3c-link-row">
            <Link href="/features" className="p3c-link">
              Explore features <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/how-it-works" className="p3c-link">
              How it works <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/download" className="p3c-link">
              Get the app <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </InfoPage>
  );
}
