import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Info, Layers, Paintbrush } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Finishing and renovation services | Get Keja",
  "Explore painting, roofing, flooring, tiling and decoration categories represented in Get Keja, and understand their request, quotation and workflow limits.",
  "/services/finishing-renovation",
);

const finishingCategoryGroups = [
  {
    label: "Painting and surface finishes",
    Icon: Paintbrush,
    categories: [
      ["Painting", "painting"],
      ["Tiling", "tiling"],
      ["Painting & Decoration", "painting_decoration"],
    ],
  },
  {
    label: "Roofing and flooring",
    Icon: Layers,
    categories: [
      ["Roofing", "roofing"],
      ["Flooring", "flooring"],
    ],
  },
];

const finishingQuestions = [
  {
    question: "Which finishing and building categories are represented?",
    answer:
      "Seeded catalogue entries include Painting (painting), Roofing (roofing), Flooring (flooring), Tiling (tiling), and Painting & Decoration (painting_decoration). These are separate categories; their presence in seed data does not confirm current app visibility or provider availability.",
  },
  {
    question: "What information might I provide for a project?",
    answer:
      "The reviewed mobile form has conditional fields for Painting & Decoration, such as surface, property type, rooms, approximate area, surface preparation, finish, and a preferred date. The other categories use the generic customer-form fallback in that source. Fields are not a mandatory checklist, and app release status has not been confirmed.",
  },
  {
    question: "Do painting, roofing, flooring and tiling use identical intake?",
    answer:
      "No. The catalogue categories are distinct. The customer form has a tailored branch for Painting & Decoration only; the server also defines optional category-specific detail schemas, but that does not mean every such field is shown in the app or that the categories share the same workflow.",
  },
  {
    question: "Does submitting a project request book a contractor?",
    answer:
      "No. A submitted request is not accepted work or a confirmed booking. An eligible provider may review an applicable request and submit a quotation. Work may proceed only after a quotation is accepted and a provider creates the operational job.",
  },
  {
    question: "Are materials, inspection or project dates included?",
    answer:
      "Not by default. Source operations can record inspection or measurement, plans, materials, quality checks and corrective work for a provider-created job, where applicable. These capabilities do not mean every project includes a site visit, supplied materials, a fixed timeline, project management, or a guaranteed completion date.",
  },
  {
    question:
      "Does Get Keja guarantee contractor qualifications or workmanship?",
    answer:
      "No such guarantee is established by catalogue entries or the workflow reviewed. No claim is made here about licences, insurance, workmanship guarantees, or post-completion warranties.",
  },
];

export default function FinishingRenovationPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Finishing and renovation</p>
          <h1>Finishing and renovation requests through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore separate painting, roofing, flooring, tiling and decoration
            categories represented in the product. The request form and any
            later job operations can vary by category.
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
          aria-labelledby="finishing-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Catalogue examples</p>
            <h2 id="finishing-categories-title">
              Distinct categories for different project scopes.
            </h2>
            <p>
              These seeded names describe category options, not a live list of
              services enabled or available in your area.
            </p>
            <p>
              “Renovation” is an editorial grouping on this page, not a separate
              seeded catalogue category.
            </p>
          </div>
          <div className="services-family-category-groups">
            {finishingCategoryGroups.map(({ label, Icon, categories }) => (
              <section key={label} aria-label={`${label} catalogue examples`}>
                <h3>
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </h3>
                <ul className="services-family-category-list">
                  {categories.map(([name, id]) => (
                    <li key={id}>
                      <span>
                        <strong>{name}</strong>
                        <code>{id}</code>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="finishing-intake-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-finishing.svg"
              alt="Illustration representing finishing work, not a completed project or workmanship guarantee"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not a completed-project example</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Describe the project</p>
            <h2 id="finishing-intake-title">
              Customer form details depend on the selected category.
            </h2>
            <p>
              In the reviewed mobile form, Painting &amp; Decoration has
              conditional fields for surface, property type, rooms, approximate
              area, surface preparation, finish and a preferred date. These
              additional fields are optional.
            </p>
            <p>
              Painting, Roofing, Flooring and Tiling use the generic customer
              form fallback in that source. The backend has optional details
              schemas for some categories, but those schemas do not establish
              that their fields appear in the customer app. The form details
              describe a request; they do not confirm a site visit, material
              supply or schedule.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="finishing-process-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="finishing-process-title">
              A request is not accepted work or a completion commitment.
            </h2>
            <p>
              Select a category shown in the mobile app and describe the
              project. An eligible provider may review an applicable request and
              submit a quotation; submitting the request alone does not confirm
              the work.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Choose a category</h3>
              <p>
                Painting, roofing, flooring, tiling and decoration are separate
                catalogue categories with different possible details.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may submit a quotation</h3>
              <p>
                A quotation is a proposal for consideration, not an automatic
                booking or a promise of a fixed price or timeline.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>A job may follow acceptance</h3>
              <p>
                After an accepted quotation, a provider may create a finishing
                job. Source operations can support inspection or measurement,
                plans, material records, quality checks and completion
                confirmation where applicable; not every category or job uses
                every step.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            The finishing workflow does not establish a site inspection for
            every project, supplied materials, labour teams, project management,
            qualifications, insurance, warranties or guaranteed completion.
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
          Category and workflow descriptions reflect repository source.
          Production availability and the current customer-facing release have
          not been confirmed.
        </p>

        <section
          className="services-family-faq"
          aria-labelledby="finishing-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Finishing and renovation FAQs
            </p>
            <h2 id="finishing-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {finishingQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="finishing-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="finishing-cta-title">See the current app availability.</h2>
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
