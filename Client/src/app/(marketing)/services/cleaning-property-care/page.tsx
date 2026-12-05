import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Bug, Home, Info, Trees } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Cleaning and property care | Get Keja",
  "Explore home, deep and office cleaning, pest-control, gardening and landscaping categories represented in Get Keja, with clear request and availability limits.",
  "/services/cleaning-property-care",
);

const categoryGroups = [
  {
    label: "Cleaning",
    Icon: Home,
    categories: [
      ["Home cleaning", "clean_home"],
      ["Deep cleaning", "clean_deep"],
      ["Office cleaning", "clean_office"],
    ],
  },
  {
    label: "Pest control",
    Icon: Bug,
    categories: [["Pest control", "pest_control_general"]],
  },
  {
    label: "Gardening and landscaping",
    Icon: Trees,
    categories: [
      ["Gardening", "gardening"],
      ["Landscaping", "landscaping_general"],
    ],
  },
];

const careQuestions = [
  {
    question: "Which cleaning and property-care categories are represented?",
    answer:
      "Catalogue seeds include Home cleaning (clean_home), Deep cleaning (clean_deep), Office cleaning (clean_office), Pest control (pest_control_general), Gardening (gardening), and Landscaping (landscaping_general). Their presence in seed data does not confirm current app visibility, provider availability, or that all categories share one workflow.",
  },
  {
    question: "How do I choose a category?",
    answer:
      "Choose only from categories shown as available in the mobile app and describe the need in the request form. The source reviewed shows a shared generic marketplace request form for these categories rather than a separate dedicated wizard for each one.",
  },
  {
    question: "Does submitting a request book a service?",
    answer:
      "No. A request is not a confirmed booking. An eligible provider may review an applicable marketplace request and submit a quotation. Any next step depends on the quotation and the parties’ decisions.",
  },
  {
    question:
      "Do cleaning, pest control and grounds-care requests share all the same steps?",
    answer:
      "The catalogue identifies distinct categories and service domains. A shared Cleaning & Property Care operations module is scoped to these categories in source, but this does not prove that each has an identical customer journey or category-specific operation. The integration test evidence reviewed exercises the job lifecycle using a Home cleaning example.",
  },
  {
    question: "Are pest-control providers licensed or treatments guaranteed?",
    answer:
      "No such claim is made. The catalogue category and request fields do not verify licensing, chemical-safety certification, treatment suitability, or pest elimination.",
  },
  {
    question:
      "Are supplies, recurring visits or grounds-care results guaranteed?",
    answer:
      "No. A category name or optional request field does not establish that supplies are included, a recurring schedule is available, or a particular gardening or landscaping result will be achieved.",
  },
  {
    question: "What can happen after a quotation is accepted?",
    answer:
      "Source code supports a provider-created Cleaning & Property Care job after a marketplace quotation is accepted. Shared operations include possible assessments, checklists, progress and completion steps, with customer confirmation. The evidence does not establish that every request will become a job or that each category uses each operation.",
  },
];

export default function CleaningPropertyCarePage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Cleaning and property care</p>
          <h1>Cleaning and property care through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore distinct cleaning, pest-control, gardening and landscaping
            categories represented in the product. They are separate service
            types—not a bundled service or proof of current provider coverage.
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
          aria-labelledby="care-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Distinct categories</p>
            <h2 id="care-categories-title">
              Choose the category that best describes the need.
            </h2>
            <p>
              The groups below reflect seeded catalogue names and their distinct
              domains. They are examples, not confirmation that those services
              are enabled or available in your area.
            </p>
          </div>
          <div className="services-family-category-groups">
            {categoryGroups.map(({ label, Icon, categories }) => (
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
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p>
            Explore <Link href="/services/pest-control">Pest Control</Link> or{" "}
            <Link href="/services/landscaping-gardening">
              Landscaping and Gardening
            </Link>{" "}
            for category-specific descriptions.
          </p>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="care-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-cleaning.svg"
              alt="Illustration representing cleaning; it does not depict pest treatment or grounds work"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Cleaning illustration only; not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="care-request-title">
              Explain the need in the app; the next steps may vary.
            </h2>
            <p>
              The app source shows a shared marketplace request form for
              category selection and a description, with a generic fallback
              rather than dedicated forms for each of these categories. An
              eligible provider may review an applicable request and submit a
              quotation.
            </p>
            <p>
              Submitting a request does not book a cleaner, pest-control
              provider, gardener or landscaper. Category-specific scope and any
              agreed next steps must not be inferred from the category label.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="care-operations-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Shared operations, distinct services
            </p>
            <h2 id="care-operations-title">
              Some later operations exist in source, not as a guarantee.
            </h2>
            <p>
              The Cleaning &amp; Property Care module is scoped in source to
              cleaning, pest control, gardening and landscaping categories.
              Integration tests exercise accepted-quotation job creation and
              lifecycle with a Home cleaning example; they do not prove each
              category has a separate tested workflow or is live in production.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Submit a category request</h3>
              <p>
                If a category is shown in the mobile app, describe the
                requirement there. A request is not a confirmed booking.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may submit a quotation</h3>
              <p>
                The generic marketplace supports provider quotations for
                eligible requests. Whether a provider responds or accepts the
                work is not guaranteed.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Further job steps depend on the agreed scope</h3>
              <p>
                Where a provider creates a job after an accepted quotation,
                shared source operations can include assessment, checklists,
                progress and completion confirmation. This does not promise
                treatment safety, supplies, a schedule or a service outcome.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            Pest-control and grounds-care categories are not evidence of
            licensing, chemical safety certification, pest elimination, or a
            particular landscape result.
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
          aria-labelledby="care-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Cleaning and care questions</p>
            <h2 id="care-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {careQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="care-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="care-cta-title">See the current app availability.</h2>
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
