import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  AirVent,
  Info,
  Refrigerator,
  Wrench,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Home maintenance and repairs | Get Keja",
  "Explore HVAC, carpentry, appliance-repair and handyman categories represented in Get Keja and learn how requests and possible quotations work.",
  "/services/home-maintenance",
);

const categories = [
  ["HVAC service", "hvac_service"],
  ["Carpentry", "carpentry"],
  ["Appliance repair", "appliance_repair"],
  ["Handyman", "handyman"],
];

const questions = [
  {
    question: "Which home-maintenance categories are represented?",
    answer:
      "Seeded catalogue entries include HVAC service (hvac_service), Carpentry (carpentry), Appliance repair (appliance_repair), and Handyman (handyman). These category names do not confirm they are enabled in the current app or that providers are available.",
  },
  {
    question: "What details should I provide?",
    answer:
      "Select a category shown in the mobile app and describe the need using the request form. Server schemas allow optional category-specific details, but the reviewed customer app form uses a generic fallback for these categories; do not assume every optional field is currently presented.",
  },
  {
    question:
      "Does an HVAC request cover every installation, repair or maintenance need?",
    answer:
      "The HVAC request schema includes optional job types for installation, maintenance, and repair. This does not confirm that all work types are offered by a provider or that the current app presents those options.",
  },
  {
    question: "Does appliance repair cover every appliance or brand?",
    answer:
      "No. The category and optional request fields for appliance category, manufacturer, model, and fault do not establish coverage for every appliance or brand, parts availability, or manufacturer authorization.",
  },
  {
    question: "Is submitting a request a confirmed appointment or repair?",
    answer:
      "No. An eligible provider may review an applicable request and submit a quotation. A request is not a confirmed booking; any job depends on the quotation being accepted and a provider creating the operational job.",
  },
  {
    question: "What operations may follow an accepted quotation?",
    answer:
      "The Home Maintenance module supports provider-created jobs and, where used, inspection or diagnosis, work plans, proposed parts, amendments, progress, and customer completion confirmation. The integration tests exercise the flow with a plumbing example; the source does not establish that each category uses every operation.",
  },
  {
    question:
      "Are same-day repairs, parts, qualifications or warranties guaranteed?",
    answer:
      "No. Source catalogue and workflow evidence does not establish a same-day appointment, parts availability, credentials, manufacturer authorization, warranty, or guaranteed fix.",
  },
];

export default function HomeMaintenancePage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Home maintenance and repairs</p>
          <h1>Home maintenance requests through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore HVAC, carpentry, appliance-repair and handyman categories
            represented in the product. Each describes a different kind of
            request; the catalogue does not guarantee provider coverage or a
            repair outcome.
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
          <p className="services-hub-hero-note">
            Service requests and provider interactions take place in the mobile
            app.
          </p>
        </div>
      </section>

      <main className="services-family-main content-main">
        <section
          className="services-family-section"
          aria-labelledby="home-maintenance-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Catalogue examples</p>
            <h2 id="home-maintenance-categories-title">
              Different categories for different repair needs.
            </h2>
            <p>
              These are seeded catalogue entries—not a confirmation that a
              category is visible in the app or available in your area.
            </p>
          </div>
          <ul className="services-family-category-list">
            {categories.map(([category, id], index) => (
              <li key={id}>
                {index === 0 ? (
                  <AirVent size={16} aria-hidden="true" />
                ) : index === 2 ? (
                  <Refrigerator size={16} aria-hidden="true" />
                ) : (
                  <Wrench size={16} aria-hidden="true" />
                )}
                {category}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="home-maintenance-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-home-maintenance.svg"
              alt="Illustration representing home maintenance, not a technician credential or completed repair"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="home-maintenance-request-title">
              Explain the issue in the app; a provider may quote.
            </h2>
            <p>
              For these categories, the reviewed mobile marketplace form uses
              category selection and a description rather than a dedicated
              customer wizard for every repair type. Server schemas define
              optional details, but that does not prove every field is shown in
              the released app.
            </p>
            <p>
              An eligible provider may review an applicable request and submit a
              quotation. A request is not a confirmed appointment, and a
              quotation does not by itself mean work has been booked.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="home-maintenance-operations-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Conditional operational steps
            </p>
            <h2 id="home-maintenance-operations-title">
              Shared module, not one guaranteed workflow for every category.
            </h2>
            <p>
              Source scopes Home Maintenance operations to HVAC, carpentry,
              appliance repair, handyman, plumbing and electrical categories.
              Its integration test exercises job creation and lifecycle with a
              general plumbing request, not each category independently.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Describe the request</h3>
              <p>
                Choose an applicable category shown in the app and explain the
                task. The category label alone does not establish the work
                provider scope.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A quotation may be submitted</h3>
              <p>
                An eligible provider may review the request and submit a
                proposal. It is not a confirmed booking or a promise to attend.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Further steps depend on the accepted scope</h3>
              <p>
                After a quotation is accepted, a provider may create a job.
                Source supports possible inspection or diagnosis, work plans,
                parts proposals, progress and completion confirmation where
                applicable.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            These operations do not guarantee same-day service, parts,
            manufacturer authorization, qualifications, warranties, or a
            successful repair.
          </p>
        </section>

        <aside
          className="services-family-availability"
          aria-label="Service availability"
        >
          Available categories and providers depend on current service coverage.
          Submitting a request does not guarantee provider availability or
          acceptance.
        </aside>
        <p className="services-family-source-note">
          Workflow descriptions are based on repository source; production
          availability and current customer-facing release status have not been
          confirmed.
        </p>

        <section
          className="services-family-faq"
          aria-labelledby="home-maintenance-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Home maintenance FAQs</p>
            <h2 id="home-maintenance-faq-title">
              What to know before you request.
            </h2>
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
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="home-maintenance-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="home-maintenance-cta-title">
              See the current app availability.
            </h2>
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
