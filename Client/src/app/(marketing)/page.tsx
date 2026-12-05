import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookmarkCheck,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ClipboardList,
  Compass,
  House,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { DownloadLinks } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Get Keja",
  "Get Keja is a mobile platform for property discovery, property workflows, and home-service requests.",
  "/",
);

const audiences = [
  {
    title: "Property seekers",
    description:
      "Search and filter available listings, save options, compare homes, and follow up with an enquiry or viewing request.",
    image: "/illustrations/audience-property-seekers.svg",
    alt: "Illustration of a home beside a property search card",
    href: "#property-discovery",
    cta: "Explore property discovery",
    icon: Search,
  },
  {
    title: "Landlords and property managers",
    description:
      "Eligible owners and managers can work with property, listing, enquiry, viewing, and rental-application workflows.",
    image: "/illustrations/audience-property-managers.svg",
    alt: "Illustration of a property manager organizing a home",
    href: "#property-management",
    cta: "See property workflows",
    icon: House,
  },
  {
    title: "Agents and caretakers",
    description:
      "Participate in supported property workflows where you have the right assignment and access.",
    image: "/illustrations/audience-agents-caretakers.svg",
    alt: "Illustration of two people coordinating property-related work",
    href: "/benefits",
    cta: "Learn about supported roles",
    icon: Users,
  },
  {
    title: "Home-service providers",
    description:
      "Eligible providers can manage supported service offerings and respond to requests through the mobile app.",
    image: "/illustrations/audience-service-providers.svg",
    alt: "Illustration of a home-service provider with a toolkit",
    href: "#home-services",
    cta: "Explore service categories",
    icon: Wrench,
  },
];

const discoverySteps = [
  {
    title: "Search and filter",
    description:
      "Narrow property options using available search and listing details.",
    image: "/illustrations/property-search.svg",
    alt: "Illustration of a map pin and a property search card",
    icon: Search,
  },
  {
    title: "Save and compare",
    description:
      "Keep track of listings and review options side by side in the app.",
    image: "/illustrations/property-saved.svg",
    alt: "Illustration of a saved home and comparison notes",
    icon: BookmarkCheck,
  },
  {
    title: "Enquire and follow up",
    description:
      "Send an enquiry, request a viewing, or continue an application workflow.",
    image: "/illustrations/property-connect.svg",
    alt: "Illustration of a message and a viewing calendar",
    icon: MessageCircle,
  },
];

const serviceGroups = [
  {
    title: "Moving",
    href: "/services/moving",
    description: "Explore moving categories and submit a request in the app.",
    image: "/illustrations/service-moving.svg",
    alt: "Illustration of a moving box and home",
  },
  {
    title: "Laundry",
    href: "/services/laundry",
    description: "Browse laundry categories and describe the service you need.",
    image: "/illustrations/service-laundry.svg",
    alt: "Illustration of folded laundry and a clean shirt",
  },
  {
    title: "Waste collection",
    href: "/services/waste-collection",
    description:
      "Explore household, bulky, recycling, and other listed categories.",
    image: "/illustrations/service-waste.svg",
    alt: "Illustration of a waste collection bin beside a recycling symbol",
  },
  {
    title: "Cleaning",
    href: "/services/cleaning-property-care",
    description: "Find cleaning categories and send a service request.",
    image: "/illustrations/service-cleaning.svg",
    alt: "Illustration of cleaning tools and a sparkling home",
  },
  {
    title: "Plumbing and electrical",
    href: "/services/plumbing-electrical",
    description:
      "Describe a plumbing or electrical request for eligible providers to review.",
    image: "/illustrations/service-maintenance.svg",
    alt: "Illustration of a wrench and a light bulb for home repairs",
  },
  {
    title: "Home maintenance",
    href: "/services/home-maintenance",
    description:
      "Explore supported maintenance and repair categories, subject to provider availability.",
    image: "/illustrations/service-home-maintenance.svg",
    alt: "Illustration of a home with a maintenance checklist",
  },
  {
    title: "Installation",
    href: "/services/technical-installation",
    description:
      "Browse installation categories such as Wi-Fi, internet, and solar.",
    image: "/illustrations/service-installation.svg",
    alt: "Illustration of a technician setting up a home connection",
  },
  {
    title: "Finishing and renovation",
    href: "/services/finishing-renovation",
    description:
      "Explore categories such as roofing, flooring, tiling, and painting.",
    image: "/illustrations/service-finishing.svg",
    alt: "Illustration of a home renovation with paint and flooring tools",
  },
];

const faqs = [
  {
    question: "Is Get Keja a website or a mobile app?",
    answer:
      "This website introduces Get Keja. Property and home-service workflows for customers and providers happen in the mobile app.",
  },
  {
    question: "Can I search for property?",
    answer:
      "The app supports property discovery, search and filters, listing details, saved options, comparison, enquiries, and viewing requests. Listings and features may vary.",
  },
  {
    question: "Can I manage property with Get Keja?",
    answer:
      "Eligible property owners and managers can use supported property, listing, enquiry, viewing, and rental-application workflows in the app.",
  },
  {
    question: "Can I request home services?",
    answer:
      "You can browse available service categories and submit a request. Eligible providers may review requests and send a quotation.",
  },
  {
    question: "Are providers available everywhere?",
    answer:
      "No availability is guaranteed. Categories and providers depend on current service coverage, and submitting a request does not guarantee acceptance.",
  },
  {
    question: "How do I download the app?",
    answer:
      "Official app-store links are not published here yet. Visit the download page for the current status.",
  },
];

function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  titleId,
}: {
  eyebrow: string;
  title: string;
  description: string;
  align?: "left" | "center";
  titleId?: string;
}) {
  return (
    <div className={`hr-section-heading hr-section-heading-${align}`}>
      <p className="hr-eyebrow">{eyebrow}</p>
      <h2 id={titleId}>{title}</h2>
      <p className="hr-section-description">{description}</p>
    </div>
  );
}

function AppScreenshotPlaceholder({ className = "" }: { className?: string }) {
  return (
    <div className={`hr-app-placeholder ${className}`}>
      <div className="hr-phone-frame" aria-hidden="true">
        <div className="hr-phone-camera" />
        <div className="hr-phone-screen">
          <span className="hr-placeholder-symbol">
            <House size={24} strokeWidth={1.7} />
          </span>
          <strong>Future app screenshot</strong>
          <span>Illustration only</span>
        </div>
      </div>
      <p>Illustrative placeholder — not a Get Keja app screenshot</p>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="hr-home">
      <section className="hr-hero" aria-labelledby="home-heading">
        <div className="hr-hero-inner">
          <div className="hr-hero-copy">
            <p className="hr-eyebrow">
              <span className="hr-eyebrow-dot" />
              Property and home services
            </p>
            <h1 id="home-heading">
              Find your next <span>keja.</span>
            </h1>
            <p className="hr-hero-description">
              Explore property, manage property-related steps, and discover
              home-service options with Get Keja&apos;s mobile app.
            </p>
            <div className="hr-hero-actions">
              <Link href="/download" className="hr-button hr-button-primary">
                Explore the app <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/how-it-works" className="hr-button hr-button-text">
                How it works <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <div className="hr-app-note">
              <span className="hr-note-icon">
                <Compass size={17} aria-hidden="true" />
              </span>
              <p>
                The website is an introduction. Customer and provider workflows
                happen in the mobile app.
              </p>
            </div>
          </div>
          <div className="hr-hero-visual">
            <Image
              src="/illustrations/hero-property-discovery.svg"
              alt="Illustration of homes, greenery, and a location pin"
              fill
              priority
              sizes="(max-width: 760px) 100vw, 55vw"
              className="hr-hero-illustration"
            />
            <div className="hr-hero-chip hr-hero-chip-top">
              <MapPin size={16} aria-hidden="true" />
              <span>Explore property</span>
            </div>
            <AppScreenshotPlaceholder className="hr-hero-app" />
          </div>
        </div>
        <div className="hr-hero-bottom" aria-hidden="true">
          <span>Discover</span>
          <span />
          <span>Connect</span>
          <span />
          <span>Continue in the app</span>
        </div>
      </section>

      <section
        className="hr-audiences hr-container"
        aria-labelledby="audience-title"
      >
        <SectionHeading
          eyebrow="One mobile platform"
          title="Built around different property journeys."
          description="Explore the workflows relevant to you. What you can do depends on your role, access, and the features currently available in the app."
          align="center"
          titleId="audience-title"
        />
        <div className="hr-audience-grid">
          {audiences.map(
            ({ title, description, image, alt, href, cta, icon: Icon }) => (
              <article className="hr-audience-card" key={title}>
                <div className="hr-audience-art">
                  <Image
                    src={image}
                    alt={alt}
                    fill
                    sizes="(max-width: 720px) 90vw, 25vw"
                  />
                </div>
                <div className="hr-audience-content">
                  <span className="hr-icon-tile">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <Link href={href} className="hr-inline-link">
                    {cta} <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ),
          )}
        </div>
      </section>

      <section
        className="hr-discovery hr-section-tint"
        id="property-discovery"
        aria-labelledby="discovery-title"
      >
        <div className="hr-container">
          <div className="hr-discovery-intro">
            <div>
              <p className="hr-eyebrow">For property seekers</p>
              <h2 id="discovery-title">Explore homes that fit your search.</h2>
            </div>
            <p>
              Move from discovery to a next step with tools designed to help you
              review available information and stay organized.
            </p>
          </div>
          <div className="hr-discovery-grid">
            {discoverySteps.map(
              ({ title, description, image, alt, icon: Icon }, index) => (
                <article className="hr-discovery-card" key={title}>
                  <div className="hr-discovery-art">
                    <Image
                      src={image}
                      alt={alt}
                      fill
                      sizes="(max-width: 720px) 90vw, 30vw"
                    />
                    <span className="hr-discovery-count">0{index + 1}</span>
                  </div>
                  <div className="hr-discovery-copy">
                    <span className="hr-icon-tile">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </article>
              ),
            )}
          </div>
          <ul className="hr-capability-list">
            <li>
              <Check size={16} aria-hidden="true" /> Location-based discovery
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Search filters and listing
              details
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Save properties and
              searches
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Compare property options
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Enquiries, viewings, and
              application steps
            </li>
          </ul>
        </div>
      </section>

      <section
        className="hr-management hr-container"
        id="property-management"
        aria-labelledby="management-title"
      >
        <div className="hr-management-art">
          <Image
            src="/illustrations/property-management.svg"
            alt="Illustration of a home, listing document, and property management checklist"
            fill
            sizes="(max-width: 760px) 100vw, 50vw"
          />
          <AppScreenshotPlaceholder className="hr-management-app" />
          <span className="hr-art-caption">Property workflows in the app</span>
        </div>
        <div className="hr-management-copy">
          <p className="hr-eyebrow">For owners and property teams</p>
          <h2 id="management-title">Keep property activity moving.</h2>
          <p>
            Eligible landlords and property managers can use supported workflows
            to manage property and listing information and follow conversations
            through the app.
          </p>
          <ul className="hr-management-list">
            <li>
              <ClipboardList size={18} aria-hidden="true" /> Property and
              listing management
            </li>
            <li>
              <MessageCircle size={18} aria-hidden="true" /> Enquiry management
            </li>
            <li>
              <CalendarDays size={18} aria-hidden="true" /> Viewing coordination
            </li>
            <li>
              <BriefcaseBusiness size={18} aria-hidden="true" /> Rental
              application workflows
            </li>
          </ul>
          <p className="hr-role-caveat">
            Agents and caretakers participate in supported workflows when they
            have the appropriate assignment and access. This is not a claim that
            every role has an independent dashboard.
          </p>
          <Link href="/benefits" className="hr-inline-link">
            Learn about supported roles{" "}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section
        className="wallet-home-intro hr-container"
        aria-labelledby="wallet-home-title"
      >
        <div className="wallet-home-icon">
          <Wallet size={23} aria-hidden="true" />
        </div>
        <div className="wallet-home-copy">
          <p className="hr-eyebrow">Get Keja Wallet</p>
          <h2 id="wallet-home-title">Keep wallet activity in view.</h2>
          <p>
            View available and pending funds, add money with M-Pesa STK or
            Pesapal, and pay invoices shown as eligible in the app.
          </p>
        </div>
        <Link className="hr-inline-link" href="/features/wallet">
          Explore Get Keja Wallet <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </section>

      <section
        className="hr-services hr-section-tint"
        id="home-services"
        aria-labelledby="services-title"
      >
        <div className="hr-container">
          <SectionHeading
            eyebrow="Home services in the app"
            title="Find the service category you need."
            description="Browse categories, describe what you need, and submit a request. Eligible providers may review requests and send a quotation."
            align="center"
            titleId="services-title"
          />
          <div className="hr-service-grid">
            {serviceGroups.map(({ title, href, description, image, alt }) => (
              <Link
                aria-label={`Explore ${title} services`}
                className="hr-service-card"
                href={href}
                key={title}
              >
                <div className="hr-service-art">
                  <Image
                    src={image}
                    alt={alt}
                    fill
                    sizes="(max-width: 620px) 44vw, 20vw"
                  />
                </div>
                <div className="hr-service-content">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <ArrowDownRight
                  className="hr-service-arrow"
                  size={18}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
          <p>
            <Link className="hr-inline-link" href="/services">
              Explore all home services{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </p>
          <p className="hr-availability-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>
              Available categories and providers depend on current service
              coverage. Submitting a request does not guarantee provider
              availability or acceptance.
            </span>
          </p>
        </div>
      </section>

      <section className="hr-how hr-container" aria-labelledby="how-title">
        <SectionHeading
          eyebrow="A simple next step"
          title="How Get Keja works."
          description="Start on mobile, explore what is available, then continue with the workflow that fits your needs."
          align="center"
          titleId="how-title"
        />
        <div className="hr-how-grid">
          <article className="hr-how-card">
            <span className="hr-how-number">01</span>
            <div className="hr-how-illustration hr-how-mobile">
              <span>
                <House size={27} aria-hidden="true" />
              </span>
            </div>
            <h3>Open Get Keja on mobile</h3>
            <p>The app is where customer and provider workflows happen.</p>
          </article>
          <article className="hr-how-card">
            <span className="hr-how-number">02</span>
            <div className="hr-how-illustration hr-how-explore">
              <span>
                <Compass size={27} aria-hidden="true" />
              </span>
            </div>
            <h3>Explore your options</h3>
            <p>Review property details or browse home-service categories.</p>
          </article>
          <article className="hr-how-card">
            <span className="hr-how-number">03</span>
            <div className="hr-how-illustration hr-how-connect">
              <span>
                <MessageCircle size={27} aria-hidden="true" />
              </span>
            </div>
            <h3>Take a supported next step</h3>
            <p>
              Enquire, request a viewing, submit a service request, or continue
              a workflow available to your role.
            </p>
          </article>
        </div>
        <Link href="/how-it-works" className="hr-button hr-button-outline">
          More about how it works <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <section className="hr-trust hr-container" aria-labelledby="trust-title">
        <div className="hr-trust-card">
          <span className="hr-trust-icon">
            <ShieldCheck size={24} aria-hidden="true" />
          </span>
          <div>
            <p className="hr-eyebrow">Stay informed</p>
            <h2 id="trust-title">Make informed choices.</h2>
            <p>
              Review the information available and independently confirm
              important property, provider, payment, and service arrangements
              before you commit. Get Keja does not guarantee a listing,
              provider, quotation, or outcome.
            </p>
            <Link href="/faq" className="hr-inline-link">
              Read common questions <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="hr-trust-art" aria-hidden="true">
            <span>
              <Check size={23} />
            </span>
            <span>
              <House size={25} />
            </span>
            <span>
              <ShieldCheck size={22} />
            </span>
          </div>
        </div>
      </section>

      <section className="hr-faq hr-container" aria-labelledby="faq-title">
        <div className="hr-faq-intro">
          <p className="hr-eyebrow">Good to know</p>
          <h2 id="faq-title">A few things to know before you start.</h2>
          <p>More answers are available in our frequently asked questions.</p>
          <Link href="/faq" className="hr-inline-link">
            Visit all FAQs <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <div className="hr-faq-list">
          {faqs.map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section
        className="hr-download hr-container"
        aria-labelledby="download-title"
      >
        <div className="hr-download-copy">
          <p className="hr-eyebrow hr-eyebrow-light">Continue on mobile</p>
          <h2 id="download-title">Continue with Get Keja on mobile.</h2>
          <p>
            Get the latest app information and continue to the mobile
            experience. Official store destinations will be linked when
            confirmed.
          </p>
          <Link href="/download" className="hr-button hr-button-light">
            Explore the app <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="hr-download-status">
          <DownloadLinks variant="dark" />
        </div>
      </section>
    </main>
  );
}
