import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Info,
  Recycle,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Waste collection requests | Get Keja",
  "Learn about waste-collection categories represented in Get Keja, how a request may receive a quotation, and what availability and collection steps do not guarantee.",
  "/services/waste-collection",
);

const wasteCategories = [
  "Residential waste collection",
  "Commercial waste collection",
  "Apartment/estate collection",
  "Scheduled collection",
  "One-time collection",
  "Bulk waste collection",
  "Recycling collection",
  "Household garbage collection",
  "Bulky waste pickup",
  "Organic / green waste",
];

const wasteQuestions = [
  {
    question: "Which waste-collection categories are represented?",
    answer:
      "Seeded catalogue examples include residential, commercial, and apartment or estate collection; scheduled and one-time collection; bulk waste; recycling; household garbage; bulky items; and organic or green waste. These seed names do not confirm current app visibility, provider coverage, or which materials a provider accepts.",
  },
  {
    question: "What information might I provide?",
    answer:
      "A property-linked waste request form in the app asks the user to select its own request category and describe the need; a preferred date is optional. The unified marketplace has separate categories and a separate request/quotation flow. Do not assume the fields in one journey are identical to the other.",
  },
  {
    question: "Does scheduled collection guarantee a repeating service?",
    answer:
      "No. A category name does not create an active schedule or guarantee repeat collections. Source code includes a separate recurring-agreement workflow that requires a provider proposal and customer decision; its live availability has not been verified.",
  },
  {
    question: "Does recycling collection guarantee that items are recycled?",
    answer:
      "No. A recycling category label does not establish a downstream recycling destination, sorting method, treatment, or environmental outcome.",
  },
  {
    question: "Can I request any kind of waste?",
    answer:
      "The category catalogue does not establish which materials an individual provider accepts. No claim is made here about hazardous or regulated waste handling. Confirm material acceptance with the relevant provider if a request progresses.",
  },
  {
    question: "What happens after a marketplace quotation is accepted?",
    answer:
      "Where a provider creates a collection job from an accepted quotation, source operations support job scheduling and status updates, handling of missed or failed collections, rescheduling, and completion submission with customer confirmation. These capabilities do not guarantee collection, a particular time, or completion.",
  },
  {
    question:
      "Are the older property-linked waste requests the same as marketplace requests?",
    answer:
      "No. The app source includes an older property-linked form with its own request categories. It is separate from seeded unified marketplace categories and quote-linked collection jobs; its labels or status do not prove marketplace availability.",
  },
];

export default function WasteCollectionServicesPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Waste collection</p>
          <h1>Waste collection requests through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore waste-related categories represented in the product and
            learn how a request may proceed to a provider quotation. Category
            names are not confirmation that a collection service is currently
            available.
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
          aria-labelledby="waste-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Collection categories</p>
            <h2 id="waste-categories-title">
              Catalogue examples for different collection needs.
            </h2>
            <p>
              These seeded names describe possible request categories; they are
              not a live list of enabled services or accepted materials.
            </p>
          </div>
          <ul className="services-family-category-list">
            {wasteCategories.map((category, index) => (
              <li key={category}>
                {index === 6 ? (
                  <Recycle size={16} aria-hidden="true" />
                ) : (
                  <Trash2 size={16} aria-hidden="true" />
                )}
                {category}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="waste-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-waste.svg"
              alt="Illustration of a waste bin and recycling symbol; it does not indicate a recycling outcome"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not evidence of disposal outcomes</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Describe the collection need</p>
            <h2 id="waste-request-title">
              The request details depend on the app journey.
            </h2>
            <p>
              A property-linked waste form in the app source asks for a request
              category and description, with an optional preferred date. That is
              a separate, older workflow—not the same as the unified marketplace
              catalogue and quotation process.
            </p>
            <p>
              The marketplace has its own seeded categories and request flow.
              Its server schema supports optional waste details such as waste
              type, quantity or bin count, frequency, and access instructions.
              This does not establish that every optional field is currently
              presented in the customer app.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="waste-process-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Request and possible next steps
            </p>
            <h2 id="waste-process-title">
              A collection request is not a confirmed pickup.
            </h2>
            <p>
              A request and quotation are the marketplace starting point.
              Additional operations are conditional on what follows.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Choose and describe</h3>
              <p>
                In the relevant app journey, choose an available category and
                explain the collection need using the details requested there.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may quote</h3>
              <p>
                An eligible provider may review an applicable marketplace
                request and submit a quotation. A request does not guarantee a
                response or acceptance.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Collection steps may follow</h3>
              <p>
                After a quotation is accepted, a provider may create a
                collection job. Source operations then support scheduling,
                status updates, exceptions, rescheduling, and completion
                confirmation where applicable.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />A recurring collection
            agreement is a separate workflow requiring a provider proposal and
            customer decision. It does not promise an active schedule,
            missed-pickup remedy, or provider availability.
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
          Workflow descriptions on this page are based on repository source;
          whether each flow is released or operating in production has not been
          confirmed.
        </p>

        <section
          className="services-family-faq"
          aria-labelledby="waste-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Waste collection questions</p>
            <h2 id="waste-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {wasteQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="waste-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="waste-cta-title">See the current app availability.</h2>
            <p>
              Official app-store destinations have not been published yet. Visit
              the app information page for the latest status.
            </p>
          </div>
          <Link className="services-hub-primary-button" href="/download">
            See app availability <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </section>

        <p className="services-family-footnote">
          <ShieldAlert size={16} aria-hidden="true" />
          Catalogue names do not establish which waste types a provider accepts
          or how collected materials are handled.
        </p>
      </main>
    </>
  );
}
