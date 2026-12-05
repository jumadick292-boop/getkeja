import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Bug, ShieldCheck } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Pest control services | Get Keja",
  "Learn how Get Keja supports Pest Control requests, provider quotations and inspection-led treatment options including fumigation where a provider declares it.",
  "/services/pest-control",
);

const pestOptions = [
  ["Pest inspection", "Inspection and pest identification"],
  ["Cockroach control", "Cockroach and crawling-insect treatment"],
  ["Bedbug treatment", "Bedbug inspection and treatment"],
  ["Rodent control", "Rodent inspection and control"],
  ["Termite treatment", "Termite inspection and treatment"],
  ["Flying-insect control", "Mosquito and flying-insect treatment"],
  ["Fumigation", "Fumigation only where explicitly supported by the provider"],
  ["Preventive treatment", "Recurring or preventive pest-control work"],
];

const pestQuestions = [
  {
    question: "What can I request through Pest Control?",
    answer:
      "The Pest Control category supports requests for inspection and possible treatment of suspected pests, including cockroaches, bedbugs, rodents, termites, flying insects, fumigation where declared, or preventive work.",
  },
  {
    question: "Can I submit fumigation or recurring-treatment requests?",
    answer:
      "Fumigation and preventive treatment are explicit provider capability options, not services assumed for every provider. Select Pest Control and describe the need; the provider must publish and confirm the applicable scope.",
  },
  {
    question: "What property details can the request include?",
    answer:
      "The reviewed mobile form can collect a pest or suspected-pest type, affected areas, property use and occupancy, severity, recurring status, preferred treatment and access or occupant notes, together with a saved service location and preferred date.",
  },
  {
    question: "Is pest elimination guaranteed?",
    answer:
      "No. A provider, quotation or category label does not guarantee pest elimination, treatment suitability, safety certification or a particular outcome.",
  },
  {
    question: "Does submitting a request confirm a visit?",
    answer:
      "No. A request is not a confirmed appointment or treatment. An eligible provider may respond with a quotation. Accepted work can progress through the shared Cleaning & Property Care visit lifecycle where supported.",
  },
];

export default function PestControlPage() {
  return (
    <>
      <section className="services-hub-hero content-hero">
        <div className="services-hub-hero-inner content-hero-inner">
          <p className="eyebrow">Pest control</p>
          <h1>Pest control services through Get Keja.</h1>
          <p className="services-hub-hero-description">
            Describe a suspected pest issue, affected areas and preferred
            approach. Providers publish the Pest Control capabilities they
            actually support.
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
          aria-labelledby="pest-options-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Provider capabilities</p>
            <h2 id="pest-options-title">
              Choose the need, then review provider scope.
            </h2>
            <p>
              Capability names describe provider-declared options. They are not
              a guarantee that every Pest Control provider supports each option.
            </p>
          </div>
          <ul className="services-family-category-list">
            {pestOptions.map(([name, description]) => (
              <li key={name}>
                <Bug size={16} aria-hidden="true" />
                <span>
                  <strong>{name}</strong>
                  <small>{description}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="services-family-feature"
          aria-labelledby="pest-request-title"
        >
          <div className="services-family-illustration">
            <Image
              src="/illustrations/service-cleaning.svg"
              alt="Illustration representing property-care requests; it does not depict pest treatment or guarantee an outcome"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration, not an app screenshot</span>
          </div>
          <div className="services-family-feature-copy">
            <p className="services-hub-eyebrow">Request and quotation</p>
            <h2 id="pest-request-title">
              Start with the visible problem and affected areas.
            </h2>
            <p>
              The mobile request can use a saved service location and collect
              category-specific Pest Control details. A provider may assess the
              situation and submit a quotation.
            </p>
            <p>
              Any accepted work may proceed through assessment, scheduling, work
              stages and completion confirmation. This page does not provide
              chemical dosage, mixing instructions or treatment guarantees.
            </p>
          </div>
        </section>

        <aside
          className="services-family-availability"
          aria-label="Pest control availability"
        >
          <ShieldCheck size={18} aria-hidden="true" />
          Provider qualifications, licensing and fumigation capability are not
          established by this page or by a catalogue category alone.
        </aside>

        <section
          className="services-family-faq"
          aria-labelledby="pest-faq-title"
        >
          <div className="services-hub-section-heading">
            <p className="services-hub-eyebrow">Pest control FAQs</p>
            <h2 id="pest-faq-title">What to know before you request.</h2>
          </div>
          <div className="services-hub-faq-list">
            {pestQuestions.map(({ question, answer }) => (
              <details className="services-hub-faq-item" key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="services-family-final-cta services-hub-final-cta"
          aria-labelledby="pest-cta-title"
        >
          <div>
            <p className="services-hub-eyebrow">Continue on mobile</p>
            <h2 id="pest-cta-title">
              Review Pest Control availability in the app.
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
