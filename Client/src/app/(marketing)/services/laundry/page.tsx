import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Info, Shirt, Sparkles } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Laundry services | Get Keja",
  "Explore laundry and textile-care categories, prepare a request, and understand how a quotation differs from a later laundry order.",
  "/services/laundry",
);

const laundryCategoryGroups = [
  {
    label: "Garment care",
    categories: [
      {
        id: "laundry_washing",
        name: "Washing",
        description: "A general washing request category.",
      },
      {
        id: "laundry_drying",
        name: "Drying",
        description: "A separate category for drying requests.",
      },
      {
        id: "laundry_ironing",
        name: "Ironing",
        description: "A category for ironing requests.",
      },
      {
        id: "laundry_folding",
        name: "Folding",
        description: "A separate folding category.",
      },
      {
        id: "laundry_wash_fold",
        name: "Wash & Fold",
        description:
          "The seed description groups everyday washing, drying, and folding.",
      },
      {
        id: "laundry_iron_only",
        name: "Ironing & Pressing",
        description:
          "The seed description specifies ironing and pressing only.",
      },
    ],
  },
  {
    label: "Household and commercial laundry",
    categories: [
      {
        id: "laundry_household",
        name: "Household laundry",
        description: "A household laundry category.",
      },
      {
        id: "laundry_commercial",
        name: "Commercial laundry",
        description:
          "A commercial category; provider capacity is not verified.",
      },
      {
        id: "laundry_bedding",
        name: "Bedding and linen",
        description: "A category for bedding and linen cleaning.",
      },
      {
        id: "laundry_textile",
        name: "Household Textiles",
        description:
          "The seed label includes curtains, rugs, and household textiles.",
      },
    ],
  },
  {
    label: "Dry cleaning and collection",
    categories: [
      {
        id: "laundry_dry_cleaning",
        name: "Dry cleaning",
        description:
          "An earlier catalogue entry; its description says “where offered.”",
      },
      {
        id: "laundry_dry_clean",
        name: "Dry Cleaning",
        description: "A separate seeded entry with an overlapping label.",
      },
      {
        id: "laundry_pickup_delivery",
        name: "Pickup and delivery",
        description:
          "A category label, not confirmation that collection or return is offered.",
      },
    ],
  },
];

const laundryQuestions = [
  {
    question: "Which laundry categories are represented in Get Keja?",
    answer:
      "Catalogue examples include washing, drying, ironing, folding, Wash & Fold, Ironing & Pressing, household laundry, commercial laundry, bedding and linen, Household Textiles, dry cleaning, and pickup and delivery. These seed records do not confirm which options are currently shown or available in the app.",
  },
  {
    question: "Why are there two dry-cleaning entries?",
    answer:
      "The catalogue source contains two separate dry-cleaning category IDs with overlapping labels. The source does not establish a customer-visible difference between them, so this page does not describe them as different treatments or services.",
  },
  {
    question: "What should I describe in a laundry request?",
    answer:
      "The reviewed marketplace form uses a category and a free-text description for laundry rather than a laundry-specific form branch. You could explain the items and the kind of care you are asking about, and mention collection or return if it matters. These are suggestions, not required fields or confirmation that a provider offers the service.",
  },
  {
    question: "Does a laundry request guarantee pickup or delivery?",
    answer:
      "No. A category or a request does not guarantee collection or return. Laundry order records can represent drop-off, collection, or both after an accepted marketplace quotation and provider-created order, but that does not confirm a particular provider offers those options.",
  },
  {
    question: "Is submitting a request the same as placing a confirmed order?",
    answer:
      "No. A marketplace request may be reviewed by an eligible provider, who may submit a quotation. A quotation must be accepted before a provider can create the separate laundry order supported by the operations workflow.",
  },
  {
    question: "What happens after a laundry order is created?",
    answer:
      "Source operations support item-level intake, inspection and discrepancy decisions, processing stages, handover records, exceptions, and customer completion confirmation. Those capabilities do not guarantee a particular treatment, garment outcome, collection, delivery, or turnaround time.",
  },
  {
    question:
      "Does the laundry app form use the same process as the marketplace?",
    answer:
      "The app source also contains an older laundry-request path that is separate from the unified marketplace request-and-quotation flow. Follow the journey shown in the current app; one path does not confirm the steps or status of the other.",
  },
  {
    question: "Is a specific turnaround time or fabric-care result guaranteed?",
    answer:
      "No. The category labels do not establish an agreed turnaround, specialist fabric-care expertise, or a damage-free result. Any scope and timing would need to be established in an applicable provider quotation and order.",
  },
];

export default function LaundryServicesPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Laundry and textile care</p>
          <h1>Laundry services through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore examples ranging from washing, folding, and pressing to
            bedding, household textiles, and commercial laundry. In the mobile
            app, a request and possible quotation are distinct from a later,
            provider-created laundry order.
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
          aria-labelledby="laundry-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Laundry categories</p>
            <h2 id="laundry-categories-title">
              Choose the category that best describes the need.
            </h2>
            <p>
              These grouped examples come from catalogue seed labels. Their
              presence here does not confirm that a category is enabled, shown
              in the current app, or available in your area. Similar labels may
              also represent separate catalogue entries without a verified
              customer-visible distinction.
            </p>
          </div>
          <div className="services-family-category-groups">
            {laundryCategoryGroups.map(({ label, categories }) => (
              <section key={label} aria-label={`${label} catalogue examples`}>
                <h3>
                  <Shirt size={18} aria-hidden="true" />
                  {label}
                </h3>
                <ul className="services-family-category-list">
                  {categories.map(({ id, name, description }) => (
                    <li data-category-id={id} key={id}>
                      <span>
                        <strong>{name}</strong>
                        <span>{description}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="services-family-boundary">
            The two dry-cleaning labels are separate seeded entries, but their
            customer-facing distinction is not verified. Check the categories
            shown in the app rather than assuming either label is available.
          </p>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="laundry-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-laundry.svg"
              alt="Illustration representing laundry care, not a mobile app screen"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="laundry-request-title">
              Describe the items and requested care in the app.
            </h2>
            <p>
              The reviewed marketplace form uses a category and a free-text
              description for laundry; it does not show a laundry-specific
              detail branch. You might explain whether your request concerns
              washing, drying, folding, ironing, dry cleaning, bedding, or
              another listed textile category. These are examples to help
              describe a need, not a promise that a category is available or
              accepted.
            </p>
            <p>
              If collection or return matters, mention it when describing the
              request and confirm the arrangement with the provider if a
              quotation is received. The source also contains an older laundry
              request path, separate from the marketplace flow; its fields and
              status should not be treated as part of a marketplace request.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="laundry-examples-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Examples to help you prepare</p>
            <h2 id="laundry-examples-title">
              Describe the items and the kind of request.
            </h2>
            <p>
              These examples explain the category labels; they are not a
              checklist of required fields or confirmation that a provider
              accepts a particular item.
            </p>
          </div>
          <ul className="services-family-category-list">
            <li>
              <Shirt size={16} aria-hidden="true" />
              <span>
                <strong>Clothing care</strong>
                Describe whether you are asking about washing, drying, folding,
                ironing, or another category shown in the app.
              </span>
            </li>
            <li>
              <Shirt size={16} aria-hidden="true" />
              <span>
                <strong>Bedding and household textiles</strong>
                Name the items, such as bedding, curtains, or rugs, so the
                request can be understood. Acceptance is not guaranteed.
              </span>
            </li>
            <li>
              <Shirt size={16} aria-hidden="true" />
              <span>
                <strong>Commercial laundry</strong>
                Explain the type of business request and items involved;
                commercial capacity and provider availability are unverified.
              </span>
            </li>
          </ul>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="laundry-order-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Possible steps after a quotation
            </p>
            <h2 id="laundry-order-title">
              Order operations are conditional on what follows.
            </h2>
            <p>
              Source supports a laundry order after an accepted marketplace
              quotation and provider action. These operations are not a promise
              that every request becomes an order.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>A request may receive a quote</h3>
              <p>
                An eligible provider may review the request and propose a
                quotation. You can consider that proposal before any order is
                created.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may create an order</h3>
              <p>
                After the quotation is accepted, a provider can create a
                separate order. Source order records support item intake and
                inspection, with customer decisions for certain discrepancies.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Processing and handover depend on the order</h3>
              <p>
                The order workflow includes processing stages, handover records,
                exceptions, and customer completion confirmation. Timing,
                collection, return, and treatment depend on the applicable
                arrangement.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            Catalogue entries and operational source code do not establish
            current release status, provider participation, collection coverage,
            or turnaround.
          </p>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="laundry-related-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Related information</p>
            <h2 id="laundry-related-title">
              Find the right service explanation.
            </h2>
            <p>
              Laundry and textile care is different from cleaning rooms or
              maintaining outdoor areas. Explore the related pages and general
              request guidance.
            </p>
          </div>
          <div className="services-hub-hero-actions">
            <Link
              className="services-hub-secondary-button"
              href="/services/cleaning-property-care"
            >
              Cleaning and property care
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link
              className="services-hub-secondary-button"
              href="/how-it-works"
            >
              How requests work
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="services-hub-secondary-button" href="/faq">
              Common questions
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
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
          availability and the current customer-facing release have not been
          confirmed.
        </p>

        <section
          className="services-family-faq"
          aria-labelledby="laundry-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Laundry questions</p>
            <h2 id="laundry-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {laundryQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="laundry-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="laundry-cta-title">See the current app availability.</h2>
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
          <Sparkles size={16} aria-hidden="true" />A laundry category does not
          promise specialist fabric care or a particular garment outcome.
        </p>
      </main>
    </>
  );
}
