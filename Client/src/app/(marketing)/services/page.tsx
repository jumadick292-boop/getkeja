import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  MessageCircle,
  Search,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Home services | Get Keja",
  "Learn how Get Keja's mobile app supports home-service requests, possible provider quotations, and the service categories represented in the product.",
  "/services",
);

const requestSteps = [
  {
    title: "Browse available categories",
    description:
      "Review the service categories shown in the app for your current coverage.",
    icon: Search,
  },
  {
    title: "Describe what you need",
    description:
      "Choose a relevant option and provide the details requested in the app.",
    icon: ClipboardList,
  },
  {
    title: "Submit a request",
    description: "Send the request through the mobile marketplace.",
    icon: MessageCircle,
  },
  {
    title: "A provider may respond",
    description:
      "An eligible provider may review the request and submit a quotation.",
    icon: CalendarCheck,
  },
  {
    title: "Continue where supported",
    description:
      "If a quotation is accepted, next steps depend on the provider and the workflow for that service.",
    icon: Wrench,
  },
];

const serviceFamilies = [
  {
    title: "Moving and relocation",
    href: "/services/moving",
    description:
      "Describe a household move or another moving-related need using the options available in the app.",
    image: "/illustrations/service-moving.svg",
    alt: "Illustration of a moving box beside a home",
  },
  {
    title: "Waste collection",
    href: "/services/waste-collection",
    description:
      "Explore available collection categories and explain the type of waste or pickup you need.",
    image: "/illustrations/service-waste.svg",
    alt: "Illustration of a waste bin with a recycling symbol",
  },
  {
    title: "Laundry and textile care",
    href: "/services/laundry",
    description:
      "Describe a laundry or textile-care request using the categories and details presented in the app.",
    image: "/illustrations/service-laundry.svg",
    alt: "Illustration of folded laundry and a clean shirt",
  },
  {
    title: "Cleaning and property care",
    href: "/services/cleaning-property-care",
    description:
      "Find the relevant available category for cleaning, pest-control, or grounds-care needs.",
    image: "/illustrations/service-cleaning.svg",
    alt: "Illustration of cleaning tools beside a home",
  },
  {
    title: "Pest control",
    href: "/services/pest-control",
    description:
      "Learn about inspection and treatment options, including provider-declared fumigation capability.",
    image: "/illustrations/service-cleaning.svg",
    alt: "Illustration representing pest-control property-care services",
  },
  {
    title: "Landscaping and gardening",
    href: "/services/landscaping-gardening",
    description:
      "Distinguish garden maintenance and gardening from broader landscaping, mowing and grounds work.",
    image: "/illustrations/service-cleaning.svg",
    alt: "Illustration representing landscaping and gardening property care",
  },
  {
    title: "Plumbing and electrical",
    href: "/services/plumbing-electrical",
    description:
      "Describe a plumbing or electrical need. A request does not provide emergency dispatch or a guaranteed response.",
    image: "/illustrations/service-maintenance.svg",
    alt: "Illustration of home repair tools beside a house",
  },
  {
    title: "Home maintenance and repairs",
    href: "/services/home-maintenance",
    description:
      "Explain a home maintenance or repair need and submit it through a category shown in the app.",
    image: "/illustrations/service-home-maintenance.svg",
    alt: "Illustration of a home beside a maintenance checklist",
  },
  {
    title: "Technical installation",
    href: "/services/technical-installation",
    description:
      "Explore available Wi-Fi, internet-installation, or solar-related request categories.",
    image: "/illustrations/service-installation.svg",
    alt: "Illustration of technical installation at a home",
  },
  {
    title: "Finishing and renovation",
    href: "/services/finishing-renovation",
    description:
      "Describe a finishing or renovation-related need, such as painting, roofing, flooring, or tiling.",
    image: "/illustrations/service-finishing.svg",
    alt: "Illustration of home finishing and renovation tools",
  },
];

const questions = [
  {
    question: "How do service requests work?",
    answer:
      "In the mobile app, browse the categories currently shown, choose one that fits, describe what you need, and submit a request. An eligible provider may review it and send a quotation. Any later steps depend on the service workflow and the people involved.",
  },
  {
    question: "Does submitting a request guarantee a provider?",
    answer:
      "No. A request does not guarantee that a provider is available, will accept it, or will respond. Available categories and providers depend on current service coverage.",
  },
  {
    question: "Is a request the same as a booking?",
    answer:
      "No. Submitting a request is not a confirmed booking or appointment. A provider response, quotation, acceptance, schedule, and service fulfilment are not guaranteed.",
  },
  {
    question: "Can I receive a quotation?",
    answer:
      "An eligible provider may review an applicable request and submit a quotation. Whether a quotation is received depends on the category, provider eligibility, and availability.",
  },
  {
    question: "Are all service categories available everywhere?",
    answer:
      "No. Categories and providers depend on current service coverage, and the categories shown in the app may vary. A category description on this page is not confirmation of current availability in your area.",
  },
  {
    question: "Where do I manage my request?",
    answer:
      "Service requests and provider interactions take place in the Get Keja mobile application. This public website explains the product; it does not provide a service-request form or customer or provider portal.",
  },
];

export default function ServicesPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Home services</p>
          <h1>Home services through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore service categories in the Get Keja mobile app, describe what
            you need, and submit a request. An eligible provider may respond
            with a quotation.
          </p>
          <div className="services-hub-hero-actions">
            <Link className="services-hub-primary-button" href="/download">
              See app availability <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link
              className="services-hub-secondary-button"
              href="/how-it-works"
            >
              How it works <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <p className="services-hub-hero-note">
            Requests and provider interactions happen in the mobile app.
          </p>
        </div>
      </section>

      <main className="services-hub-main content-main">
        <section
          className="services-hub-workflow"
          aria-labelledby="request-workflow-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">A request, step by step</p>
            <h2 id="request-workflow-title">
              Start with what you need. Next steps can vary.
            </h2>
            <p>
              The app provides a shared request and quotation path. Further
              service operations depend on the category and the participants.
            </p>
          </div>
          <ol className="services-hub-steps">
            {requestSteps.map(({ title, description, icon: Icon }, index) => (
              <li className="services-hub-step" key={title}>
                <span className="services-hub-step-icon">
                  <Icon size={19} aria-hidden="true" />
                </span>
                <span className="services-hub-step-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
          <p className="services-hub-workflow-note">
            <ShieldAlert size={18} aria-hidden="true" />A submitted request is
            not a confirmed booking. A quotation, provider response,
            appointment, or completed service is not guaranteed.
          </p>
        </section>

        <section
          className="services-hub-families"
          aria-labelledby="service-families-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Service families</p>
            <h2 id="service-families-title">
              Explore the kinds of service needs represented in Get Keja.
            </h2>
            <p>
              These descriptions group service categories for orientation.
              Category names and options shown in the app may vary by release
              and current service coverage.
            </p>
          </div>
          <div className="services-hub-family-grid">
            {serviceFamilies.map(({ title, href, description, image, alt }) => (
              <Link
                aria-label={`Explore ${title} services`}
                className="services-hub-family-card services-hub-family-link"
                href={href}
                key={title}
              >
                <div className="services-hub-family-image">
                  <Image
                    src={image}
                    alt={alt}
                    fill
                    sizes="(max-width: 700px) 100vw, (max-width: 1050px) 50vw, 440px"
                  />
                </div>
                <div className="services-hub-family-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <aside
          className="services-hub-availability"
          aria-label="Service availability"
        >
          <span className="services-hub-availability-icon">
            <ShieldAlert size={20} aria-hidden="true" />
          </span>
          <p>
            Available categories and providers depend on current service
            coverage. Submitting a request does not guarantee provider
            availability or acceptance.
          </p>
        </aside>

        <section
          className="services-hub-app-boundary"
          aria-labelledby="mobile-workflow-title"
        >
          <div className="services-hub-app-boundary-icon">
            <MessageCircle size={22} aria-hidden="true" />
          </div>
          <div>
            <p className="services-hub-eyebrow">Continue in the app</p>
            <h2 id="mobile-workflow-title">
              The website explains the service. The app is where you use it.
            </h2>
            <p>
              Browse available categories, submit a request, and continue any
              supported provider conversation in the Get Keja mobile
              application. This page does not provide a service-request form,
              online booking, or a customer or provider portal.
            </p>
          </div>
        </section>

        <section
          className="services-hub-faq"
          aria-labelledby="services-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Common questions</p>
            <h2 id="services-faq-title">What to know before you start.</h2>
          </div>
          <div className="services-hub-faq-list">
            {questions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-hub-final-cta"
          aria-labelledby="services-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="services-cta-title">See the current app availability.</h2>
            <p>
              Official app-store destinations have not been published yet. Visit
              the app information page for the latest status.
            </p>
          </div>
          <Link className="services-hub-primary-button" href="/download">
            See app availability <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      </main>
    </>
  );
}
