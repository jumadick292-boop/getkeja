import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Info, PlugZap, Wrench } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Plumbing and electrical services | Get Keja",
  "Explore plumbing and electrical request categories represented in Get Keja and learn how requests, possible quotations, and service availability work.",
  "/services/plumbing-electrical",
);

const categories = [
  "General plumbing",
  "Plumbing category labelled emergency",
  "General electrical work",
  "Electrical wiring and rewiring",
];

const questions = [
  {
    question: "Which plumbing and electrical categories are represented?",
    answer:
      "Seeded catalogue entries include Plumbing (plumbing_general), Emergency plumbing (plumbing_emergency), Electrical (electrical_general), and Wiring and rewiring (electrical_wiring). The emergency label is a category name only; it does not mean emergency response is available.",
  },
  {
    question: "Does the plumbing emergency category provide urgent dispatch?",
    answer:
      "No. The category name does not establish immediate dispatch, 24/7 coverage, a response time, or any emergency service. Get Keja is not an emergency-response service. If there is an immediate danger, use the appropriate local emergency service.",
  },
  {
    question: "How do I submit a plumbing or electrical request?",
    answer:
      "If a category is shown as available in the mobile app, select it and describe the need in the marketplace request form. The app source shows a shared generic form for these categories, not a dedicated customer wizard for each trade.",
  },
  {
    question: "Is submitting a request a confirmed appointment?",
    answer:
      "No. A submitted request is not a confirmed booking or appointment. An eligible provider may review an applicable request and submit a quotation. A quotation is a proposal; any next step depends on whether it is accepted and on subsequent provider action.",
  },
  {
    question: "Does Get Keja verify trade licences or guarantee a repair?",
    answer:
      "No such claim is made. Catalogue entries and request workflows do not establish licensing, certification, inspections, insurance, a repair outcome, or a warranty.",
  },
  {
    question:
      "Do all plumbing and electrical categories follow the same service workflow?",
    answer:
      "They are separate catalogue categories. Source code maps these categories to shared Home Maintenance operations after a provider creates a job from an accepted quotation, but this does not prove each category has an identical customer journey or is currently available.",
  },
];

export default function PlumbingElectricalPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Plumbing and electrical</p>
          <h1>Plumbing and electrical requests through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore plumbing and electrical categories represented in the
            product. A request lets you describe a need; it is not emergency
            dispatch, a provider assignment, or a confirmed appointment.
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
          aria-labelledby="plumbing-electrical-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Catalogue examples</p>
            <h2 id="plumbing-electrical-categories-title">
              Distinct categories for different reported needs.
            </h2>
            <p>
              Names below reflect seeded catalogue entries; they do not confirm
              that the categories are enabled, visible, or available where you
              are.
            </p>
          </div>
          <ul className="services-family-category-list">
            {categories.map((category, index) => (
              <li key={category}>
                {index < 2 ? (
                  <Wrench size={16} aria-hidden="true" />
                ) : (
                  <PlugZap size={16} aria-hidden="true" />
                )}
                {category}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="plumbing-electrical-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-maintenance.svg"
              alt="Illustration of home repair tools; it does not indicate emergency response or trade credentials"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="plumbing-electrical-request-title">
              Describe the issue in the app; a provider may quote.
            </h2>
            <p>
              The marketplace uses a shared request form: choose an applicable
              category and describe the job. The Plumbing and Electrical
              categories are distinct, and the reviewed app form does not show a
              separate dedicated wizard for each one.
            </p>
            <p>
              An eligible provider may review an applicable request and submit a
              quotation. Submitting the request does not accept a quotation or
              confirm a booking, appointment, arrival, or repair.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="plumbing-electrical-operations-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Possible steps after a quotation
            </p>
            <h2 id="plumbing-electrical-operations-title">
              Shared operations apply only if a job follows.
            </h2>
            <p>
              Source includes Home Maintenance operations for plumbing and
              electrical category families. Its integration test exercises
              accepted-quotation job creation and lifecycle with a general
              plumbing example—not every electrical or emergency-labelled
              category.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Submit a request</h3>
              <p>
                Use a category shown in the mobile app and describe the need. A
                request is not an appointment.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may send a quotation</h3>
              <p>
                An eligible provider may review the request and propose work.
                The proposal is not itself a confirmed visit.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>A job may follow acceptance</h3>
              <p>
                Where a quotation is accepted and the provider creates a job,
                source operations support inspection, work progress, proposed
                changes, and customer completion confirmation where applicable.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            The emergency-labelled category does not provide verified emergency
            dispatch. The source does not establish trade licensing, inspections
            for every job, insurance, warranties, or guaranteed repair outcomes.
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
          aria-labelledby="plumbing-electrical-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Plumbing and electrical FAQs</p>
            <h2 id="plumbing-electrical-faq-title">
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
          aria-labelledby="plumbing-electrical-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="plumbing-electrical-cta-title">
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
