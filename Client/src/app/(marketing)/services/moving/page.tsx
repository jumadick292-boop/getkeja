import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  CalendarDays,
  ShieldAlert,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Moving services | Get Keja",
  "Explore moving-related categories represented in Get Keja and learn how a household move request, possible quotation, and later supported steps work.",
  "/services/moving",
);

const movingCategories = [
  "Household moving",
  "Apartment moving",
  "Office moving",
  "Commercial moving",
  "Local moving",
  "Long-distance moving",
  "Furniture transport",
  "Appliance transport",
  "Packing and unpacking",
  "Loading and unloading",
];

const movingQuestions = [
  {
    question: "Which moving categories are represented in Get Keja?",
    answer:
      "The seeded service catalogue includes household, apartment, office, commercial, local and long-distance moving, furniture and appliance transport, packing and unpacking, and loading and unloading. This catalogue list does not confirm that every option is enabled or shown in the current app.",
  },
  {
    question: "What details might I provide for a household move?",
    answer:
      "The household moving wizard can ask about pickup and destination, property and load details, access at each location, and a preferred date. What applies depends on the move and the fields presented in the app. A requested date is not a confirmed schedule.",
  },
  {
    question: "Does submitting a moving request reserve a mover or date?",
    answer:
      "No. A submitted request is not a booking or confirmed appointment. An eligible provider may review it and submit a quotation, but a response, provider, agreed date, or completed move is not guaranteed.",
  },
  {
    question: "Does the household moving wizard cover every moving category?",
    answer:
      "The dedicated six-step wizard submits a household request using the moving_household category. Do not assume that apartment, office, commercial, transport-only, packing, or loading categories use the same wizard.",
  },
  {
    question: "What happens after a quotation is accepted?",
    answer:
      "Where a provider creates a moving job from an accepted quotation, the moving workflow in source supports operational steps such as progress updates, assessments, proposed changes, and completion submission with customer confirmation. The existence of those steps does not guarantee transport, packing, loading, tracking, insurance, timing, or completion.",
  },
  {
    question: "Are older moving requests the same as marketplace requests?",
    answer:
      "No. The codebase contains a separate older property-linked moving request flow. It should not be treated as the same process as a unified marketplace request, quotation, and provider-created moving job.",
  },
];

export default function MovingServicesPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Moving and relocation</p>
          <h1>Moving services through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Explore moving-related categories represented in the product. For
            household moves, the mobile app includes a dedicated request wizard.
            Other moving categories should not be assumed to use that same flow.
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
          aria-labelledby="moving-categories-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Moving categories</p>
            <h2 id="moving-categories-title">
              Examples in the seeded service catalogue.
            </h2>
            <p>
              These are catalogue names, not confirmation that each category is
              currently enabled, visible in the app, or available where you
              live.
            </p>
          </div>
          <ul className="services-family-category-list">
            {movingCategories.map((category) => (
              <li key={category}>
                <Boxes size={16} aria-hidden="true" />
                {category}
              </li>
            ))}
          </ul>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="household-moving-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-moving.svg"
              alt="Illustration of a moving box beside a home"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Household moving</p>
            <h2 id="household-moving-title">
              A household-specific way to describe a move.
            </h2>
            <p>
              The mobile app source includes a six-step household moving wizard,
              submitted as the <code>moving_household</code> category. It can
              ask for pickup and destination details, property and load
              information, access considerations, and a preferred date.
            </p>
            <p>
              The wizard is specific to household moving. It does not establish
              that every seeded moving category is available or uses the same
              intake.
            </p>
          </div>
        </section>

        <section
          className="services-family-section"
          aria-labelledby="moving-process-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">
              Request and possible next steps
            </p>
            <h2 id="moving-process-title">
              A request starts a conversation; it does not book a move.
            </h2>
            <p>
              The general marketplace flow is separate from the household
              wizard’s extra intake details.
            </p>
          </div>
          <ol className="services-family-process">
            <li>
              <span>01</span>
              <h3>Describe the request</h3>
              <p>
                Choose a moving category shown in the app and provide the
                description and details requested for that flow.
              </p>
            </li>
            <li>
              <span>02</span>
              <h3>A provider may quote</h3>
              <p>
                An eligible provider may review an applicable request and submit
                a quotation. A quotation is not a confirmed booking.
              </p>
            </li>
            <li>
              <span>03</span>
              <h3>Job steps depend on what follows</h3>
              <p>
                After a quotation is accepted, a provider may create a moving
                job. The source workflow then supports progress, assessments,
                proposed changes, and customer completion confirmation where
                applicable.
              </p>
            </li>
          </ol>
          <p className="services-family-boundary">
            <ShieldAlert size={18} aria-hidden="true" />
            Older property-linked moving requests are a separate code path. They
            are not evidence that every marketplace request becomes a
            quote-linked moving job.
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
          aria-labelledby="moving-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Moving questions</p>
            <h2 id="moving-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {movingQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="moving-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="moving-cta-title">See the current app availability.</h2>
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
          <CalendarDays size={16} aria-hidden="true" />
          Any preferred date is a request only; it does not confirm a moving
          schedule.
        </p>
      </main>
    </>
  );
}
