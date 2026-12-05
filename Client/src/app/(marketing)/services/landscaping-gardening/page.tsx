import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Leaf, Sprout, Trees } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Landscaping and gardening services | Get Keja",
  "Explore distinct Landscaping and Gardening requests, from recurring garden maintenance to mowing, trimming, planting and broader grounds work.",
  "/services/landscaping-gardening",
);

const categoryGroups = [
  {
    label: "Gardening",
    Icon: Sprout,
    description: "Ongoing or one-time garden maintenance and care.",
    options: [
      "Mowing",
      "Trimming",
      "Planting",
      "Garden cleanup",
      "Preventive maintenance",
    ],
  },
  {
    label: "Landscaping",
    Icon: Trees,
    description: "Broader landscaping work and outdoor space improvement.",
    options: [
      "Grounds maintenance",
      "Planting",
      "Trimming",
      "Landscape setup",
      "Cleanup",
    ],
  },
];

const groundsQuestions = [
  {
    question: "What is the difference between Gardening and Landscaping?",
    answer:
      "Gardening describes garden maintenance and recurring or one-time care, while Landscaping covers broader grounds or outdoor-space work. Both share the landscaping domain and provider catalogue foundation.",
  },
  {
    question: "What details can I provide?",
    answer:
      "A Landscaping or Gardening request can describe work type, approximate area, vegetation or garden condition, requested tasks, frequency, site conditions, access restrictions, hazards, a preferred date and notes.",
  },
  {
    question:
      "Does Get Keja provide automated irrigation or smart garden management?",
    answer:
      "No. No automated irrigation, smart-garden, remote monitoring or similar integration is advertised here.",
  },
  {
    question: "Does a quotation guarantee a particular grounds result?",
    answer:
      "No. Provider scope, timing, materials and outcome must be agreed directly through the supported quotation and job process. A catalogue category does not guarantee a specific landscaping result.",
  },
  {
    question: "Does submitting a request confirm a visit?",
    answer:
      "No. It is not a confirmed booking or appointment. An eligible provider may submit a quotation, and later work depends on acceptance and provider job creation.",
  },
];

export default function LandscapingGardeningPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Landscaping and gardening</p>
          <h1>Landscaping and gardening services through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Distinguish routine garden care from broader landscaping work.
            Describe the area, work type, access and preferred frequency before
            a provider may quote.
          </p>
          <div className="services-hub-hero-actions">
            <Link className="services-hub-primary-button" href="/download">
              See app availability <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="services-hub-secondary-button" href="/services">
              <ArrowLeft size={16} aria-hidden="true" />
              All service families
            </Link>
          </div>
        </div>
      </section>

      <main className="services-family-main content-main">
        <section
          className="services-family-section"
          aria-labelledby="grounds-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Distinct but related categories
            </p>
            <h2 id="grounds-categories-title">
              Choose the scope that fits the property.
            </h2>
          </div>
          <div className="services-family-category-groups">
            {categoryGroups.map(({ label, Icon, description, options }) => (
              <section key={label} aria-label={`${label} category`}>
                <h3>
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </h3>
                <p>{description}</p>
                <ul className="services-family-category-list">
                  {options.map((option) => (
                    <li key={option}>
                      <Leaf size={15} aria-hidden="true" />
                      {option}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="grounds-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-cleaning.svg"
              alt="Illustration representing grounds-care requests; it does not depict a completed landscaping project"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="grounds-request-title">
              Explain the area and the work you need.
            </h2>
            <p>
              Use a saved service location and describe the vegetation,
              requested tasks, frequency, access and relevant hazards. A
              provider may inspect or quote from the submitted scope.
            </p>
            <p>
              Accepted work can reuse the shared Cleaning &amp; Property Care
              visit lifecycle for assessment, scheduling, work stages, evidence
              and customer completion confirmation.
            </p>
          </div>
        </section>

        <aside
          className="services-family-availability"
          aria-label="Landscaping availability"
        >
          Provider availability, equipment, materials and recurring schedules
          are not guaranteed by the category or capability label.
        </aside>

        <section
          className="services-family-faq"
          aria-labelledby="grounds-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Landscaping and gardening FAQs
            </p>
            <h2 id="grounds-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {groundsQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="grounds-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="grounds-cta-title">
              Review Landscaping and Gardening availability.
            </h2>
            <p>App-store destinations have not been published yet.</p>
          </div>
          <Link className="services-hub-primary-button" href="/download">
            See app availability <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>
      </main>
    </>
  );
}
