import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  BriefcaseBusiness,
  House,
  MessageCircle,
  Users,
  Wrench,
} from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Benefits | Get Keja",
  "See how Get Keja supports property seekers, property teams, and home-service customers and providers through its mobile app.",
  "/benefits",
);

const audiences = [
  {
    name: "Property seekers",
    task: "Find and assess rental options",
    support:
      "Browse published listings, refine searches, review details, save and compare options, send enquiries or viewing requests, and follow supported rental application steps.",
    image: "/illustrations/property-search.svg",
    alt: "Illustration of property search, a home, and a map pin",
    icon: House,
  },
  {
    name: "Property owners and eligible managers",
    task: "Organize property information and activity",
    support:
      "Manage permitted property and listing information, handle enquiries, coordinate viewings, and follow supported application and tenant workflows within role-based permissions.",
    image: "/illustrations/property-management.svg",
    alt: "Illustration of a home and property-management checklist",
    icon: Building2,
  },
  {
    name: "Agents and caretakers",
    task: "Take part in assigned property workflows",
    support:
      "Support viewing coordination and relevant property activity through the workflows and permissions assigned to the account.",
    image: "/illustrations/property-connect.svg",
    alt: "Illustration of a conversation and follow-up checklist",
    icon: BriefcaseBusiness,
  },
  {
    name: "Home-service customers",
    task: "Describe a home-service requirement",
    support:
      "Explore relevant categories, describe what is needed, and submit a request in the app. Eligible providers may respond with a quotation.",
    image: "/illustrations/service-maintenance.svg",
    alt: "Illustration of home repair tools beside a house",
    icon: Wrench,
  },
  {
    name: "Eligible service providers",
    task: "Review relevant requests and respond",
    support:
      "Providers who meet applicable onboarding and approval requirements may review requests and submit quotations where the supported workflow allows.",
    image: "/illustrations/service-installation.svg",
    alt: "Illustration of technical installation at a home",
    icon: Users,
  },
];

export default function BenefitsPage() {
  return (
    <InfoPage
      eyebrow="Who it's for"
      title="Useful support for different property journeys."
      intro="Get Keja brings property and home-service workflows into one mobile platform. What you can do depends on your role and the workflow available to you."
    >
      <div className="p3c-page p3c-benefits">
        <div className="p3c-mobile-note">
          <span>
            <House size={18} aria-hidden="true" />
          </span>
          <p>
            The website explains the platform. Customer and provider workflows
            happen in the mobile app.
          </p>
          <Link href="/how-it-works" className="p3c-link">
            See how it works <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <section
          className="p3c-section"
          aria-labelledby="benefits-comparison-title"
        >
          <div className="p3c-section-heading">
            <p className="p3c-eyebrow">Practical benefits by audience</p>
            <h2 id="benefits-comparison-title">
              A clearer view of the next task.
            </h2>
            <p>
              Compare the task each audience may have with the app support
              available for that workflow.
            </p>
          </div>

          <div className="p3c-comparison-list">
            {audiences.map(
              ({ name, task, support, image, alt, icon: Icon }, index) => (
                <article className="p3c-comparison-card" key={name}>
                  <div className="p3c-comparison-audience">
                    <span className="p3c-comparison-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="p3c-comparison-image">
                      <Image
                        src={image}
                        alt={alt}
                        fill
                        sizes="(max-width: 700px) 25vw, 150px"
                      />
                    </div>
                    <span className="p3c-icon">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3>{name}</h3>
                  </div>
                  <div className="p3c-comparison-cell">
                    <p className="p3c-comparison-label">Task</p>
                    <p className="p3c-comparison-task">{task}</p>
                  </div>
                  <div className="p3c-comparison-cell p3c-comparison-support">
                    <p className="p3c-comparison-label">
                      How Get Keja supports it
                    </p>
                    <p>{support}</p>
                  </div>
                </article>
              ),
            )}
          </div>
        </section>

        <section
          className="p3c-benefit-note"
          aria-labelledby="benefits-availability-title"
        >
          <span className="p3c-icon">
            <MessageCircle size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="benefits-availability-title">
              Service categories are not an availability guarantee.
            </h2>
            <p>
              Available categories and providers depend on current service
              coverage. Submitting a request does not guarantee provider
              availability or acceptance.
            </p>
            <p>
              Providers must meet applicable onboarding and approval
              requirements before participating. Provider responses and
              quotations depend on eligible providers reviewing the request; the
              platform does not promise jobs, earnings, commissions, or payouts.
            </p>
          </div>
        </section>

        <section
          className="p3c-closing"
          aria-labelledby="benefits-closing-title"
        >
          <div>
            <p className="p3c-eyebrow">Keep exploring</p>
            <h2 id="benefits-closing-title">
              Find the workflow that fits your next step.
            </h2>
          </div>
          <div className="p3c-link-row">
            <Link href="/features" className="p3c-link">
              Explore features <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/how-it-works" className="p3c-link">
              How it works <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/faq" className="p3c-link">
              FAQs <ArrowRight size={15} aria-hidden="true" />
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
