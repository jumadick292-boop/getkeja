import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Cctv,
  Info,
  Network,
  Sun,
  Tv,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Technical installation services | Get Keja",
  "Explore Wi-Fi, internet, solar, TV and CCTV installation categories represented in Get Keja, with an explanation of their distinct request details and quotation steps.",
  "/services/technical-installation",
);

const connectivityCategories = [
  {
    name: "Wi-Fi Installation & Configuration",
    id: "wifi_installation",
  },
  {
    name: "Internet Installation & Connectivity",
    id: "internet_installation",
  },
];

const technicalQuestions = [
  {
    question: "Which technical installation categories are represented?",
    answer:
      "The catalogue includes Wi-Fi Installation & Configuration (wifi_installation), Internet Installation & Connectivity (internet_installation), Solar Installation & Maintenance (solar_installation), TV Installation & Mounting (tv_installation), and CCTV & Security Camera Installation (cctv_installation). These records do not confirm current app visibility or availability where you live.",
  },
  {
    question: "Does Get Keja provide internet service?",
    answer:
      "No. Internet installation is a catalogue category for installation and connectivity-related requests; it does not mean Get Keja is an internet service provider or guarantee an internet connection, speed, or coverage.",
  },
  {
    question: "Are TV installation and CCTV installation the same service?",
    answer:
      "No. TV installation and mounting is a separate catalogue category from CCTV and security camera installation. TV requests can cover mounting and cable preferences, while CCTV requests can cover camera quantity, indoor or outdoor coverage and connection preferences. Get Keja does not advertise camera-feed monitoring or remote recording storage.",
  },
  {
    question: "Do Wi-Fi and internet requests use the same details?",
    answer:
      "Wi-Fi and internet remain separate categories. The reviewed mobile request form uses a shared conditional detail section for these two categories. Solar has a different conditional section, so its request details should not be assumed to match theirs.",
  },
  {
    question: "Does a solar request include equipment or approvals?",
    answer:
      "No such inclusion or approval is guaranteed. Optional request details can describe an existing system and approximate requirements, but the catalogue and form do not establish equipment supply, electrical compliance, grid approval, certification, savings, or a warranty.",
  },
  {
    question: "Does submitting an installation request book a technician?",
    answer:
      "No. A submitted request is not a confirmed booking or appointment. An eligible provider may review an applicable request and submit a quotation. A job may follow only after a quotation is accepted and a provider creates the operational job.",
  },
  {
    question: "What happens after an accepted quotation?",
    answer:
      "For a provider-created job, the installation operations source supports possible assessments, plans, equipment records, testing, progress and customer completion confirmation. Which steps apply can vary; these capabilities do not guarantee an appointment, installation result, technician qualification, or after-installation support.",
  },
];

export default function TechnicalInstallationPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Technical installation</p>
          <h1>Technical installation requests through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore distinct Wi-Fi, internet and solar installation categories
            represented in the product. Request details differ by category, and
            a submitted request is not a confirmed installation.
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
          aria-labelledby="technical-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Catalogue examples</p>
            <h2 id="technical-categories-title">
              Different categories for connectivity and solar needs.
            </h2>
            <p>
              These are seeded catalogue labels, not confirmation that a
              category is enabled, visible, or available in the current app.
            </p>
          </div>
          <div className="services-family-category-groups">
            <section aria-label="Connectivity catalogue examples">
              <h3>
                <Network size={18} aria-hidden="true" />
                Connectivity
              </h3>
              <ul className="services-family-category-list">
                {connectivityCategories.map(({ name, id }) => (
                  <li key={id}>
                    <span>
                      <strong>{name}</strong>
                      <code>{id}</code>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Solar catalogue examples">
              <h3>
                <Sun size={18} aria-hidden="true" />
                Solar
              </h3>
              <ul className="services-family-category-list">
                <li>
                  <span>
                    <strong>Solar Installation &amp; Maintenance</strong>
                    <code>solar_installation</code>
                  </span>
                </li>
              </ul>
            </section>
            <section aria-label="TV and CCTV catalogue examples">
              <h3>
                <Tv size={18} aria-hidden="true" />
                TV and CCTV
              </h3>
              <ul className="services-family-category-list">
                <li>
                  <Tv size={16} aria-hidden="true" />
                  <span>
                    <strong>TV Installation &amp; Mounting</strong>
                    <code>tv_installation</code>
                  </span>
                </li>
                <li>
                  <Cctv size={16} aria-hidden="true" />
                  <span>
                    <strong>CCTV &amp; Security Camera Installation</strong>
                    <code>cctv_installation</code>
                  </span>
                </li>
              </ul>
            </section>
          </div>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="technical-intake-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-installation.svg"
              alt="Illustration representing technical installation, not an app screenshot or proof of installation performance"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Different request details</p>
            <h2 id="technical-intake-title">
              The mobile form branches by installation category.
            </h2>
            <p>
              In the reviewed app source, Wi-Fi and internet are distinct
              categories that share conditional fields for property context,
              rooms, coverage area, existing network equipment, job type and a
              preferred date. Solar has a separate conditional section for
              property context, job type, an existing system, approximate power
              requirements, existing equipment and a preferred assessment date.
              TV and CCTV remain distinct categories: TV requests can describe
              TV quantity, mounting and cable preferences, while CCTV requests
              can describe camera quantity, indoor or outdoor coverage,
              connection type and existing equipment.
            </p>
            <p>
              These additional fields are optional and appear only in their
              corresponding form branches; they are not mandatory details for
              every category. Source code does not confirm the current release
              or availability of these categories.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="technical-process-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="technical-process-title">
              A request starts a conversation; it does not confirm the work.
            </h2>
            <p>
              Use a category shown in the mobile app to describe the need and
              submit a marketplace request. An eligible provider may review it
              and submit a quotation for consideration.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Choose and describe</h3>
              <p>
                Select an available category in the app and provide relevant
                details. Wi-Fi, internet and solar intake are not identical.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may quote</h3>
              <p>
                An eligible provider may review the request and propose work.
                Submitting a request does not accept a quotation or reserve an
                appointment.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Operations may follow acceptance</h3>
              <p>
                After a quotation is accepted, a provider may create an
                installation job. Source operations support possible
                assessments, plans, equipment records, testing and completion
                confirmation, but not every job is shown to use every step.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <Info size={18} aria-hidden="true" />
            Catalogue entries and operational features do not establish
            installation appointments, nationwide coverage, certification,
            compliance, equipment supply, warranties or system performance.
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
          aria-labelledby="technical-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Technical installation FAQs</p>
            <h2 id="technical-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {technicalQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="technical-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="technical-cta-title">See the current app availability.</h2>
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
