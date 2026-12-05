import Link from "next/link";
import { AlertTriangle, CircleHelp } from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Terms information | Get Keja",
  "Review the scope and limitations of Get Keja app workflows. This terms summary requires company and legal review before publication.",
  "/terms",
);

const contents = [
  ["platform", "The platform and its role"],
  ["accounts", "Accounts and user information"],
  ["property", "Property listings and rental workflows"],
  ["roles", "Roles and permissions"],
  ["services", "Home-service requests and quotations"],
  ["content", "Communications, content, and conduct"],
  ["availability", "Availability and limitations"],
  ["accounts-ending", "Pausing, deletion, and restrictions"],
  ["legal-review", "Terms requiring confirmation"],
];

export default function TermsPage() {
  return (
    <main className="legal-page">
      <header className="legal-hero">
        <p className="legal-eyebrow">Terms information</p>
        <h1>Using the Get Keja mobile platform</h1>
        <p>
          A plain-language description of the app’s current workflows and known
          limitations, pending publication of approved terms.
        </p>
      </header>

      <div className="legal-layout">
        <aside className="legal-toc" aria-label="Terms page sections">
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
            aria-labelledby="terms-status-title"
          >
            <AlertTriangle size={20} aria-hidden="true" />
            <div>
              <h2 id="terms-status-title">
                Draft summary — legal review required
              </h2>
              <p>
                The previous page linked to an external terms page that could
                not be reached from this environment. No approved terms,
                governing-law clause, effective date, or legal entity details
                were available in the repository. This page is not a substitute
                for final terms reviewed by Get Keja and a qualified lawyer, and
                should not be represented as the approved operative agreement.
              </p>
              <p>
                <strong>Effective date:</strong> Not confirmed. No last-updated
                date is asserted.
              </p>
            </div>
          </section>

          <nav className="legal-mobile-toc" aria-label="Terms page sections">
            {contents.map(([id, label]) => (
              <a href={`#${id}`} key={id}>
                {label}
              </a>
            ))}
          </nav>

          <section id="platform" className="legal-section">
            <h2>The platform and its role</h2>
            <p>
              Get Keja is a mobile platform for property discovery and
              property-related workflows, and for home-service requests.
              Customer and provider workflows are carried out in the mobile app;
              this public website provides information and app-download
              guidance.
            </p>
            <p>
              The app provides tools for users to interact. The code and
              reviewed materials do not establish that Get Keja owns,
              represents, inspects, or guarantees every listed property or
              service, or that it is a party to every user arrangement. The
              exact legal role of the platform must be confirmed.
            </p>
          </section>

          <section id="accounts" className="legal-section">
            <h2>Accounts and user information</h2>
            <p>
              App registration includes a required terms-acceptance checkbox,
              and the server requires a terms-accepted value. The reviewed
              implementation does not establish which exact policy text or
              version that value refers to. The policy owner must confirm how
              acceptance is recorded and how updated terms are presented.
            </p>
            <p>
              Account profiles and workflows use information submitted by users.
              The repository does not establish approved contractual standards
              for account accuracy, identity verification, responsibility for
              account activity, or age eligibility. Those requirements should be
              confirmed and stated in the final terms rather than inferred here.
            </p>
          </section>

          <section id="property" className="legal-section">
            <h2>Property listings and rental workflows</h2>
            <p>
              Depending on account role and permissions, the app supports
              viewing published listings, reviewing property details, contacting
              relevant parties, requesting viewings, and following supported
              application or tenancy steps. Owners and managers can manage
              permitted property information and respond to relevant activity;
              assigned agents or caretakers may participate in workflows
              available to their accounts.
            </p>
            <p>
              Listing information is supplied and managed by users and
              representatives. The platform does not guarantee that each listing
              is current, accurate, available, or suitable. A viewing request is
              not a guaranteed viewing, and an application does not guarantee
              approval, a tenancy, or a completed transaction. Users should
              confirm material property details with the appropriate
              representative before relying on them.
            </p>
          </section>

          <section id="roles" className="legal-section">
            <h2>Roles and permissions</h2>
            <p>
              Access to property and service activity is role- and
              permission-based. Owners, eligible managers, agents, caretakers,
              customers, and providers do not necessarily have identical access
              or independent dashboards. Agents and caretakers participate in
              assigned workflows within the permissions granted to their
              accounts.
            </p>
            <p>
              Provider onboarding and eligibility checks are subject to
              applicable app processes. The repository does not establish a
              blanket approval, professional licence, certification, insurance,
              or endorsement for all providers or services.
            </p>
          </section>

          <section id="services" className="legal-section">
            <h2>Home-service requests and quotations</h2>
            <p>
              Users can explore available categories, describe a service
              requirement, and submit a request in the app. Eligible providers
              may respond with quotations where the relevant workflow and
              service coverage permit.
            </p>
            <p>
              Available categories and providers depend on current service
              coverage. Submitting a request does not guarantee provider
              availability or acceptance. A category selection does not mean
              that a provider is approved or available. The app does not
              guarantee a quotation, price, response time, service quality,
              completion, licence, insurance, or warranty.
            </p>
            <p>
              No commission, earnings, payout, or settlement capability is
              promised by this description. Payment terms, if any apply to a
              particular arrangement, require separate confirmation and should
              not be inferred from the request-and-quotation workflow.
            </p>
          </section>

          <section id="content" className="legal-section">
            <h2>Communications, uploaded content, and conduct</h2>
            <p>
              The app supports communications and user-submitted material in
              relevant property and service workflows. The exact user
              warranties, permitted-content rules, intellectual-property
              licence, moderation process, and handling of complaints or
              takedown requests were not verified in the reviewed materials.
              These provisions require explicit product-owner and legal approval
              before publication.
            </p>
            <p>
              Specific acceptable-use standards, prohibited-misuse rules,
              reporting channels, and abuse-handling procedures were not
              established by the reviewed materials. These must be confirmed by
              the product owner and legal counsel rather than added here as new
              contractual restrictions.
            </p>
          </section>

          <section id="availability" className="legal-section">
            <h2>Availability and limitations</h2>
            <p>
              Platform features, service categories, providers, and property
              listings may vary by eligibility, role, location, and current
              service coverage. No uninterrupted availability, emergency
              response, or 24/7 service is promised. The reviewed materials do
              not establish final outage, maintenance, third-party service, or
              liability terms.
            </p>
            <p>
              A successful rental, service request, provider response, or
              transaction depends on the relevant users and circumstances; the
              platform cannot be described as guaranteeing those outcomes.
            </p>
          </section>

          <section id="accounts-ending" className="legal-section">
            <h2>Pausing, deletion, and account restrictions</h2>
            <p>
              The app provides account pause and deletion controls, and
              administrative account restrictions exist in the product. Exact
              grounds, notice, appeal process, effects on records, and
              consequences for user arrangements are not established by the
              reviewed public-facing materials. These rules require confirmation
              before they are stated as contractual terms.
            </p>
          </section>

          <section id="legal-review" className="legal-section">
            <h2>Terms requiring confirmation</h2>
            <p>
              The repository does not establish the contracting legal entity,
              governing law, dispute forum or process, limitation of liability,
              warranties, user-content licence, fees, or final account
              suspension and termination rules. These are material legal terms
              and must be drafted or confirmed by qualified counsel; none is
              invented on this page.
            </p>
            <p>
              No jurisdiction-specific compliance, licence, registration,
              professional status, or legal advice is asserted here. For privacy
              information, see the{" "}
              <Link href="/privacy">privacy information page</Link>. For general
              product questions, use the{" "}
              <Link href="/contact">contact page</Link>.
            </p>
          </section>

          <aside className="legal-review-note">
            <CircleHelp size={18} aria-hidden="true" />
            <p>
              Product features and eligibility can change. This draft is not
              legal advice or a final agreement. Get Keja should publish
              approved terms and confirm the applicable effective date before
              directing users to rely on them.
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
