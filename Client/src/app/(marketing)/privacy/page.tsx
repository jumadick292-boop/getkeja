import Link from "next/link";
import { AlertTriangle, CircleHelp } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Privacy information | Get Keja",
  "Privacy information about data handled by Get Keja app workflows, with unresolved practices clearly identified for review.",
  "/privacy",
);

const contents = [
  ["information", "Information the app may handle"],
  ["location", "Location information"],
  ["purposes", "How information is used"],
  ["sharing", "When information may be shared"],
  ["choices", "Your account and privacy controls"],
  ["retention", "Account deletion and retention"],
  ["security", "Security and service providers"],
  ["contact", "Questions and publication status"],
];

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <header className="legal-hero">
        <p className="legal-eyebrow">Privacy information</p>
        <h1>How information is handled in Get Keja</h1>
        <p>
          This page summarizes privacy-related behavior evidenced in the
          repository. It is not a complete or legally approved privacy policy.
        </p>
      </header>

      <div className="legal-layout">
        <aside className="legal-toc" aria-label="Privacy page sections">
          <p>On this page</p>
          <nav>
            {contents.map(([id, label]) => (
              <a href={`#${id}`} key={id}>
                {label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="legal-content">
          <section
            className="legal-status"
            aria-labelledby="privacy-status-title"
          >
            <AlertTriangle size={20} aria-hidden="true" />
            <div>
              <h2 id="privacy-status-title">
                Review required before publication
              </h2>
              <p>
                The previous page linked to an external policy that could not be
                reached from this environment. No approved policy text was
                present in the repository. This evidence-based summary must be
                reviewed and completed by Get Keja and a qualified privacy
                lawyer before it is treated as the operative policy.
              </p>
              <p>
                <strong>Effective date:</strong> Not confirmed. No last-updated
                date is asserted.
              </p>
            </div>
          </section>

          <nav className="legal-mobile-toc" aria-label="Privacy page sections">
            {contents.map(([id, label]) => (
              <a href={`#${id}`} key={id}>
                {label}
              </a>
            ))}
          </nav>

          <section id="information" className="legal-section">
            <h2>Information the app may handle</h2>
            <p>
              The information involved depends on the account and features used.
              Repository code contains account export and workflow records for
              the following examples; this list is not a complete inventory of
              production data or third-party processing.
            </p>
            <ul>
              <li>
                <strong>Account and profile:</strong> names, email or phone
                identifiers, verification state, profile details, and provider
                or organization profile information supplied during relevant
                workflows.
              </li>
              <li>
                <strong>Property activity:</strong> property and listing
                details, addresses or selected coordinates, ownership or
                assignment records, listing media, enquiries, viewing requests,
                applications, and related tenancy or document records where
                used.
              </li>
              <li>
                <strong>Search and preferences:</strong> saved locations, saved
                searches or listings, account settings, notification choices,
                and privacy preferences where those features are used.
              </li>
              <li>
                <strong>Messages and service workflows:</strong> messages
                between participants, service requests, quotation records,
                attachments, and job-related information where the relevant
                workflow is used.
              </li>
              <li>
                <strong>Device and security:</strong> session and device
                identifiers, app or device details, IP address, user-agent
                information, approximate city/country fields, authentication
                events, and notification or security records represented in the
                account system.
              </li>
            </ul>
            <p>
              Exact production collection, optional fields, processor access,
              and information received from other participants require
              confirmation by the service owner.
            </p>
          </section>

          <section id="location" className="legal-section">
            <h2>Location information</h2>
            <p>
              Property and profile location flows support selecting a map pin or
              searching for a place, then saving or updating the chosen
              coordinates and address details. The app also has an explicit “use
              current location” action in location pickers; it requests device
              location permission and obtains a position when the user invokes
              that action.
            </p>
            <p>
              This is not evidence of continuous live GPS tracking across the
              app. Separate operational workflows may support scoped, opt-in
              location sharing; the exact deployed behavior, notice, and
              retention for each such workflow must be described and approved
              before publication.
            </p>
          </section>

          <section id="purposes" className="legal-section">
            <h2>How information is used</h2>
            <p>
              The implementation uses account and workflow information to
              operate sign-in and account settings; show property listings and
              manage permitted property activity; support enquiries, viewings,
              applications, messages, service requests and quotations; and
              operate account security, sessions, notifications, and related
              platform functions.
            </p>
            <p>
              The app exposes preferences for marketing email, analytics
              tracking, personalized advertising, and data sharing. The
              existence of those controls does not establish which analytics,
              advertising, or partner-processing practices are active in
              production. Those practices, defaults, and preference effects need
              confirmation; this page makes no claim that such processing is or
              is not occurring.
            </p>
          </section>

          <section id="sharing" className="legal-section">
            <h2>When information may be shared</h2>
            <p>
              Property, enquiry, viewing, application, message, service-request
              or quotation information may be made available to the relevant
              participants in that workflow, subject to app permissions and
              access rules. These participants can include property owners or
              managers, assigned agents or caretakers, applicants, customers,
              and eligible service providers.
            </p>
            <p>
              The repository does not establish a complete list of
              infrastructure providers, subprocessors, their locations,
              contractual roles, or all disclosure circumstances. Those details
              must be confirmed. This page does not claim that information is
              never shared or sold.
            </p>
          </section>

          <section id="choices" className="legal-section">
            <h2>Your account and privacy controls</h2>
            <p>
              The mobile app includes account/profile and notification
              preference screens, privacy preference controls, a data-export
              request, and account pause/deletion actions. The account export
              implementation includes selected account, profile, device,
              session, security, property, application, and site-visit records;
              it should not be assumed to include every record or third-party
              copy.
            </p>
            <p>
              These product controls are not a statement of all rights available
              under applicable law or of how every request is handled. The
              process for access, correction, objection, portability,
              complaints, and requests concerning other participants&apos;
              records requires legal and operational confirmation.
            </p>
          </section>

          <section id="retention" className="legal-section">
            <h2>Account deletion and retention</h2>
            <p>
              The account implementation marks a user-requested deletion,
              revokes their sessions, and includes a restoration window of 30
              days. A scheduled worker processes selected account and profile
              information after that window, including login identifiers,
              profile assets, verification documents, device and session
              records, and selected preference and notification records.
            </p>
            <p>
              The code does not establish a complete deletion schedule for every
              property, tenancy, communication, service, audit, backup, or
              third-party record. Do not interpret the 30-day restoration window
              as a guarantee that every copy is erased on a particular date.
              Retention periods and exceptions require confirmation.
            </p>
          </section>

          <section id="security" className="legal-section">
            <h2>Security and service providers</h2>
            <p>
              The repository includes authentication, session, role and
              resource-access controls, and security-event records. Source code
              alone cannot establish the controls used in each deployed
              environment, the complete security program, or the security
              practices of external infrastructure providers. No system can be
              described here as absolutely secure, and no encryption, backup,
              recovery, or incident-response guarantee is made.
            </p>
          </section>

          <section id="contact" className="legal-section">
            <h2>Questions and publication status</h2>
            <p>
              The address below appears in existing app and website materials,
              but its monitoring and deliverability have not been verified. No
              privacy contact owner or response time was established in the
              reviewed materials.
            </p>
            <p>
              Listed address:{" "}
              <a href="mailto:support@getkeja.com">support@getkeja.com</a>{" "}
              <span className="legal-inline-note">
                (operational status unverified)
              </span>
            </p>
            <p>
              Company identity, applicable jurisdiction, legal bases,
              controller/processor roles, regulator contact details, and
              applicable individual-rights process must be confirmed by
              qualified counsel. No specific law or compliance status is
              asserted here.
            </p>
          </section>

          <aside className="legal-review-note">
            <CircleHelp size={18} aria-hidden="true" />
            <p>
              For product information, see the{" "}
              <Link href="/contact">contact page</Link>. This draft is not legal
              advice and should not replace an approved privacy notice.
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
