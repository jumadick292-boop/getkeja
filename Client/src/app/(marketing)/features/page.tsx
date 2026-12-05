import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookmarkCheck,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
  House,
  Info,
  MessageCircle,
  Search,
  Wallet,
} from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Features | Get Keja",
  "Explore Get Keja mobile features for property discovery, property management workflows, communication, and home-service requests.",
  "/features",
);

const seekerFeatures = [
  {
    title: "Search and filter",
    description:
      "Explore published property listings and narrow options with available search filters.",
    icon: Search,
  },
  {
    title: "Review listing details",
    description:
      "Look through the information available for a property and follow up with the relevant contact.",
    icon: House,
  },
  {
    title: "Save properties and searches",
    description:
      "Keep track of listings and search criteria you want to revisit in the app.",
    icon: BookmarkCheck,
  },
  {
    title: "Compare options",
    description:
      "Review selected property options side by side; details may vary between listings.",
    icon: ClipboardList,
  },
  {
    title: "Enquire and request viewings",
    description:
      "Send an enquiry or request a viewing. The relevant property contact confirms any next step.",
    icon: CalendarDays,
  },
  {
    title: "Continue application steps",
    description:
      "Follow supported rental application and proposal workflows without any promise of approval.",
    icon: FileText,
  },
];

const serviceGroups = [
  {
    title: "Moving and relocation",
    href: "/services/moving",
    description:
      "Moving categories for household, apartment, office, and related requests.",
    image: "/illustrations/service-moving.svg",
    alt: "Illustration of a moving box beside a home",
  },
  {
    title: "Laundry and textile care",
    href: "/services/laundry",
    description:
      "Browse listed laundry categories and describe the care or collection request.",
    image: "/illustrations/service-laundry.svg",
    alt: "Illustration of laundry care and folded clothing",
  },
  {
    title: "Cleaning and property care",
    href: "/services/cleaning-property-care",
    description:
      "Explore home, deep-cleaning, office-cleaning, and related categories.",
    image: "/illustrations/service-cleaning.svg",
    alt: "Illustration of cleaning tools beside a home",
  },
  {
    title: "Waste collection",
    href: "/services/waste-collection",
    description:
      "View waste-collection categories such as household, bulky, and recycling requests.",
    image: "/illustrations/service-waste.svg",
    alt: "Illustration of a waste bin and recycling symbol",
  },
  {
    title: "Plumbing and electrical",
    href: "/services/plumbing-electrical",
    description:
      "Submit a request describing the work you need; emergency response is not guaranteed.",
    image: "/illustrations/service-maintenance.svg",
    alt: "Illustration of home repair tools",
  },
  {
    title: "Home maintenance and repairs",
    href: "/services/home-maintenance",
    description:
      "Explore supported maintenance categories and explain the issue in your request.",
    image: "/illustrations/service-home-maintenance.svg",
    alt: "Illustration of a home beside a maintenance checklist",
  },
  {
    title: "Technical installation",
    href: "/services/technical-installation",
    description:
      "Browse installation categories including Wi-Fi, internet, and solar-related requests.",
    image: "/illustrations/service-installation.svg",
    alt: "Illustration of technical installation at a home",
  },
  {
    title: "Finishing and renovation",
    href: "/services/finishing-renovation",
    description:
      "Explore categories such as roofing, flooring, tiling, and painting.",
    image: "/illustrations/service-finishing.svg",
    alt: "Illustration of home finishing and renovation tools",
  },
];

function PageSectionHeading({
  eyebrow,
  title,
  description,
  id,
}: {
  eyebrow: string;
  title: string;
  description: string;
  id: string;
}) {
  return (
    <div className="p3-section-heading">
      <p className="p3-eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

export default function FeaturesPage() {
  return (
    <InfoPage
      eyebrow="Explore Get Keja"
      title="Useful tools for property and home-service journeys."
      intro="Get Keja brings property discovery, supported property workflows, and home-service requests together in a mobile platform."
    >
      <div className="p3-page">
        <div className="p3-mobile-note">
          <span className="p3-note-icon">
            <House size={18} aria-hidden="true" />
          </span>
          <p>
            This website is an introduction. Property and provider workflows
            happen in the mobile app.
          </p>
          <Link href="/how-it-works" className="p3-text-link">
            See how it works <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <section
          className="p3-feature-section"
          aria-labelledby="p3-seeker-title"
        >
          <div className="p3-section-heading-row">
            <PageSectionHeading
              eyebrow="For property seekers"
              title="Explore property, then choose your next step."
              description="Use the app to review published listings and keep your search organized. The information available can vary by property."
              id="p3-seeker-title"
            />
            <Link
              href="/how-it-works#property-seekers"
              className="p3-text-link"
            >
              Follow the seeker journey{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="p3-seeker-layout">
            <div className="p3-seeker-art">
              <Image
                src="/illustrations/property-search.svg"
                alt="Illustration of property search, a home, and a map pin"
                fill
                sizes="(max-width: 760px) 100vw, 42vw"
              />
              <div className="p3-art-label">
                <Search size={15} aria-hidden="true" />
                Property discovery in the app
              </div>
            </div>
            <ul className="p3-check-list">
              {seekerFeatures.map(({ title, description }) => (
                <li key={title}>
                  <span className="p3-check-icon">
                    <Check size={15} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          className="p3-feature-section p3-management-section"
          aria-labelledby="p3-management-title"
        >
          <div className="p3-management-layout">
            <div className="p3-management-copy">
              <PageSectionHeading
                eyebrow="For eligible property owners and managers"
                title="Keep property information and activity organized."
                description="The app supports property and listing workflows for users with the relevant access."
                id="p3-management-title"
              />
              <ul className="p3-management-list">
                <li>
                  <House size={18} aria-hidden="true" />
                  <span>
                    Manage property and listing information and media.
                  </span>
                </li>
                <li>
                  <MessageCircle size={18} aria-hidden="true" />
                  <span>Review and handle property enquiries.</span>
                </li>
                <li>
                  <CalendarDays size={18} aria-hidden="true" />
                  <span>Coordinate supported viewing workflows.</span>
                </li>
                <li>
                  <FileText size={18} aria-hidden="true" />
                  <span>
                    Follow rental application, proposal, communication, and
                    tenant-onboarding steps where supported.
                  </span>
                </li>
              </ul>
              <p className="p3-role-note">
                Agent and caretaker activity is limited to supported,
                assignment-scoped workflows. Access varies by role; this is not
                a claim of an independent dashboard or unrestricted permissions.
              </p>
              <Link
                href="/how-it-works#property-teams"
                className="p3-text-link"
              >
                See property-team steps{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="p3-management-art">
              <Image
                src="/illustrations/property-management.svg"
                alt="Illustration of a home and a property-management checklist"
                fill
                sizes="(max-width: 760px) 100vw, 48vw"
              />
              <span className="p3-future-label">
                <span aria-hidden="true" />
                Illustration, not an app screenshot
              </span>
            </div>
          </div>
        </section>

        <section
          className="p3-feature-section wallet-feature-highlight"
          aria-labelledby="p3-wallet-title"
        >
          <div className="wallet-feature-highlight-icon">
            <Wallet size={24} aria-hidden="true" />
          </div>
          <div>
            <p className="p3-eyebrow">Get Keja Wallet</p>
            <h2 id="p3-wallet-title">
              View balances, fund your wallet, and pay eligible invoices.
            </h2>
            <p>
              The authenticated app separates available and pending funds,
              supports M-Pesa STK and Pesapal funding, and shows invoices
              eligible for wallet payment.
            </p>
            <Link href="/features/wallet" className="p3-text-link">
              Learn about Get Keja Wallet{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section
          className="p3-feature-section"
          aria-labelledby="p3-services-title"
        >
          <PageSectionHeading
            eyebrow="Home services"
            title="Start with the category that fits your request."
            description="Browse a category, describe the service you need, and submit a request through the app. Eligible providers may review it and send a quotation."
            id="p3-services-title"
          />
          <div className="p3-service-grid">
            {serviceGroups.map(({ title, href, description, image, alt }) => (
              <Link
                aria-label={`Explore ${title} services`}
                className="p3-service-card"
                href={href}
                key={title}
              >
                <div className="p3-service-art">
                  <Image
                    src={image}
                    alt={alt}
                    fill
                    sizes="(max-width: 620px) 45vw, 25vw"
                  />
                </div>
                <div className="p3-service-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </Link>
            ))}
          </div>
          <p>
            <Link className="p3-text-link" href="/services">
              Browse all home services{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </p>
          <p className="p3-availability">
            <Info size={19} aria-hidden="true" />
            <span>
              Available categories and providers depend on current service
              coverage. Submitting a request does not guarantee provider
              availability or acceptance.
            </span>
          </p>
          <p className="p3-service-lifecycle-note">
            Categories differ in the operational steps supported in the app.
            Seeing a category does not mean a provider is active or that every
            category has the same job-management workflow.
          </p>
        </section>

        <section
          className="p3-communication-section"
          aria-labelledby="p3-communication-title"
        >
          <div className="p3-communication-art">
            <Image
              src="/illustrations/property-connect.svg"
              alt="Illustration of a conversation and follow-up checklist"
              fill
              sizes="(max-width: 760px) 100vw, 38vw"
            />
          </div>
          <div className="p3-communication-copy">
            <p className="p3-eyebrow">Communication and activity</p>
            <h2 id="p3-communication-title">
              Keep the next step connected to the right workflow.
            </h2>
            <p>
              Send property enquiries, continue supported conversations, follow
              viewing coordination, and take part in rental application or
              proposal steps in the app. Replies, appointments, and decisions
              depend on the people involved.
            </p>
            <div className="p3-link-row">
              <Link href="/faq" className="p3-text-link">
                Read common questions{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/how-it-works" className="p3-text-link">
                How it works <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </InfoPage>
  );
}
