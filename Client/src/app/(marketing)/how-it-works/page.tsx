import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardList,
  Download,
  FileText,
  House,
  Info,
  MapPin,
  MessageCircle,
  Search,
  Wrench,
} from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "How it works | Get Keja",
  "Learn how property seekers, eligible property teams, and home-service customers use Get Keja's mobile app.",
  "/how-it-works",
);

const seekerSteps = [
  {
    title: "Open Get Keja on mobile",
    description:
      "Use the mobile app for property and service workflows. Official app-store links are not published on this website yet.",
    icon: Download,
  },
  {
    title: "Explore published listings",
    description: "Browse the property listings currently available in the app.",
    icon: House,
  },
  {
    title: "Refine your search",
    description:
      "Use available search filters, location information, and listing details to review options.",
    icon: Search,
  },
  {
    title: "Save or compare options",
    description:
      "Keep suitable properties and searches for later or compare selected options.",
    icon: ClipboardList,
  },
  {
    title: "Enquire or request a viewing",
    description:
      "Send an enquiry, request a viewing, or continue a supported application or proposal step.",
    icon: CalendarDays,
  },
  {
    title: "Follow up in the app",
    description:
      "Continue through the supported communication and application workflow. A response or approval is not guaranteed.",
    icon: MessageCircle,
  },
];

const propertyTeamSteps = [
  {
    title: "Open the relevant app workflow",
    description:
      "Use the property workflow available for your account and assigned responsibilities.",
    icon: House,
  },
  {
    title: "Complete applicable eligibility steps",
    description:
      "Complete the onboarding, profile, verification, permission, or assignment requirements that apply to your role.",
    icon: ClipboardList,
  },
  {
    title: "Manage permitted property information",
    description:
      "Maintain property and listing information and media where your access allows.",
    icon: ClipboardList,
  },
  {
    title: "Handle supported property activity",
    description:
      "Work with enquiries, viewing coordination, applications, and tenant communication where supported.",
    icon: MessageCircle,
  },
];

const serviceSteps = [
  {
    title: "Open service categories",
    description: "Review the categories currently shown in the mobile app.",
    icon: Wrench,
  },
  {
    title: "Choose a relevant category",
    description:
      "Select a category that best matches the service you are looking for.",
    icon: ClipboardList,
  },
  {
    title: "Describe the requirement",
    description: "Provide the request details asked for in the app.",
    icon: FileText,
  },
  {
    title: "Submit the request",
    description: "Send your request through the marketplace workflow.",
    icon: ArrowRight,
  },
  {
    title: "Wait for an eligible provider response",
    description:
      "An eligible provider may review the request and submit a quotation.",
    icon: MessageCircle,
  },
  {
    title: "Continue supported job steps",
    description:
      "If a request progresses, continue through the workflow available for that service category.",
    icon: Check,
  },
];

function ProcessSection({
  id,
  eyebrow,
  title,
  description,
  image,
  imageAlt,
  steps,
  className = "",
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  steps: {
    title: string;
    description: string;
    icon: typeof House;
  }[];
  className?: string;
}) {
  return (
    <section
      className={`p3-process-section ${className}`}
      id={id}
      aria-labelledby={`${id}-title`}
    >
      <div className="p3-process-heading">
        <p className="p3-eyebrow">{eyebrow}</p>
        <h2 id={`${id}-title`}>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="p3-process-layout">
        <div className="p3-process-art">
          <Image
            src={image}
            alt={imageAlt}
            fill
            sizes="(max-width: 760px) 100vw, 36vw"
          />
        </div>
        <ol className="p3-process-list">
          {steps.map(
            (
              { title: stepTitle, description: stepDescription, icon: Icon },
              index,
            ) => (
              <li className="p3-process-step" key={stepTitle}>
                <span className="p3-process-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="p3-process-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <div>
                  <h3>{stepTitle}</h3>
                  <p>{stepDescription}</p>
                </div>
              </li>
            ),
          )}
        </ol>
      </div>
    </section>
  );
}

export default function HowItWorksPage() {
  return (
    <InfoPage
      eyebrow="A guide to the app"
      title="Different journeys, clear next steps."
      intro="Get Keja's public website explains the platform. Property and home-service workflows happen in the mobile app."
    >
      <div className="p3-page p3-how-page">
        <div className="p3-how-intro">
          <span className="p3-how-intro-icon">
            <MapPin size={20} aria-hidden="true" />
          </span>
          <p>
            Your next step depends on what you are looking for, your role, and
            what is currently available in the app.
          </p>
          <Link href="/features" className="p3-text-link">
            Explore app features <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <ProcessSection
          id="property-seekers"
          eyebrow="For property seekers"
          title="From search to a property conversation."
          description="Use the app to explore available listings, organize options, and follow up with the relevant contact."
          image="/illustrations/property-search.svg"
          imageAlt="Illustration of property search, a home, and a map pin"
          steps={seekerSteps}
        />

        <ProcessSection
          id="property-teams"
          eyebrow="For property owners and teams"
          title="Manage the property steps you are permitted to handle."
          description="Property owners and managers can use supported workflows. Agent and caretaker activity depends on assigned responsibilities and access."
          image="/illustrations/property-management.svg"
          imageAlt="Illustration of a home and property-management checklist"
          steps={propertyTeamSteps}
          className="p3-process-tint"
        />

        <ProcessSection
          id="service-requests"
          eyebrow="For home-service requests"
          title="Describe what you need and follow the request."
          description="The marketplace supports category browsing and requests. What happens after submission depends on provider eligibility, availability, and the workflow for that category."
          image="/illustrations/service-maintenance.svg"
          imageAlt="Illustration of home repair tools beside a house"
          steps={serviceSteps}
        />

        <aside className="p3-participant-note" aria-label="Availability note">
          <span>
            <Info size={19} aria-hidden="true" />
          </span>
          <div>
            <h2>Responses depend on the people involved.</h2>
            <p>
              Provider responses, quotations, approvals, visits, and service
              fulfilment depend on the relevant participants and availability.
              Available categories and providers depend on current service
              coverage. Submitting a request does not guarantee provider
              availability or acceptance.
            </p>
          </div>
        </aside>

        <div className="p3-next-links">
          <div>
            <p className="p3-eyebrow">Keep exploring</p>
            <h2>Choose what you want to learn about next.</h2>
          </div>
          <div className="p3-link-row">
            <Link href="/features" className="p3-text-link">
              Features <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/faq" className="p3-text-link">
              FAQs <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/download" className="p3-text-link">
              App information <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </InfoPage>
  );
}
