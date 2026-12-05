import Link from "next/link";
import { ArrowRight, HelpCircle } from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "FAQs | Get Keja",
  "Answers about Get Keja's mobile app, property workflows, service requests, provider participation, and app availability.",
  "/faq",
);

const faqGroups = [
  {
    id: "about-the-app",
    title: "About the app",
    questions: [
      {
        question: "What is Get Keja?",
        answer:
          "Get Keja is a mobile platform for property discovery, supported property workflows, and exploring home-service options.",
      },
      {
        question:
          "Is this website where I search for property or manage services?",
        answer:
          "No. This public website explains the platform. Property and home-service workflows are handled in the mobile app; this site does not provide customer or provider dashboards.",
      },
      {
        question: "Where can I download the Get Keja app?",
        answer:
          "Official Google Play and Apple App Store destinations have not been verified or published here. Visit the download page for the current status. Do not use unofficial download links.",
        link: { href: "/download", label: "View app download information" },
      },
    ],
  },
  {
    id: "property-seekers",
    title: "Finding and enquiring about property",
    questions: [
      {
        question: "Can I search and filter property listings?",
        answer:
          "The app supports exploring published listings and using available search filters. Listing information and availability can vary, so review the details for each property.",
      },
      {
        question: "Can I save, compare, or ask about a property?",
        answer:
          "Supported seeker workflows include saving properties and searches, comparing selected options, and sending enquiries or viewing requests. A viewing, response, or application outcome depends on the relevant participants.",
      },
      {
        question:
          "Does Get Keja verify every listing or guarantee its availability?",
        answer:
          "Do not treat information on a listing as a guarantee. Review the details and independently confirm important property, payment, and service arrangements with the relevant contact before committing.",
      },
    ],
  },
  {
    id: "property-teams",
    title: "Owners, managers, agents, and caretakers",
    questions: [
      {
        question: "What can property owners and managers do?",
        answer:
          "Eligible owners and managers can use supported app workflows for permitted property and listing information, enquiries, viewing coordination, and rental application or tenant steps. Access depends on the account and applicable permissions.",
      },
      {
        question: "Do agents and caretakers have separate dashboards?",
        answer:
          "The public website does not offer role dashboards. Agents and caretakers may participate in assigned property workflows according to their responsibilities and account permissions; access is not identical for every role.",
      },
      {
        question: "Can every property manager publish or edit listings?",
        answer:
          "Available actions depend on role, eligibility, assignment, and the workflow supported for the account. The platform does not promise unrestricted access for every manager or agent.",
      },
    ],
  },
  {
    id: "home-services",
    title: "Home-service requests and providers",
    questions: [
      {
        question: "How do home-service requests work?",
        answer:
          "In the app, explore a relevant category, describe the requirement, and submit a request. Eligible providers may review applicable requests and submit quotations where the workflow supports it.",
      },
      {
        question: "Does a category mean a provider is available in my area?",
        answer:
          "No. A category in the app does not confirm that an approved provider is available, active, or able to take a request in your location. Available categories and providers depend on current service coverage. Submitting a request does not guarantee provider availability or acceptance.",
      },
      {
        question:
          "Are service requests confirmed bookings or guaranteed quotations?",
        answer:
          "No. Provider responses, quotations, acceptance, visits, and service fulfilment depend on the relevant participants and availability. A submitted request is not a confirmed booking.",
      },
      {
        question: "How do service providers participate?",
        answer:
          "Provider participation is subject to applicable onboarding, eligibility, and approval requirements. Eligible providers may review applicable requests and submit a quotation where the supported workflow allows. The platform does not promise jobs, earnings, commissions, or payouts.",
      },
    ],
  },
  {
    id: "wallet",
    title: "Get Keja Wallet",
    questions: [
      {
        question: "Which methods can I use to add money to my wallet?",
        answer:
          "The customer wallet supports M-Pesa STK Push and Pesapal hosted checkout. Funding status is tracked in the app; confirmation timing can vary.",
        link: {
          href: "/features/wallet",
          label: "Learn about Get Keja Wallet",
        },
      },
      {
        question: "Can I use my wallet to pay any invoice?",
        answer:
          "No. The app shows invoices eligible for your account. Do not assume every rental, property, service, or marketplace invoice is supported.",
        link: {
          href: "/features/wallet",
          label: "See wallet payment details",
        },
      },
      {
        question: "Can I use pending funds to pay an invoice?",
        answer:
          "No. Invoice payment uses available funds; pending funds are displayed separately and are not spendable available balance.",
      },
      {
        question: "Does switching roles combine wallet balances?",
        answer:
          "No. Switching active roles does not combine balances or transfer wallet ownership. Wallet access follows the authenticated account and its permissions.",
      },
    ],
  },
  {
    id: "accounts-and-support",
    title: "Accounts and support",
    questions: [
      {
        question:
          "How do I get help with an account, property, or service issue?",
        answer:
          "Use the relevant workflow and information in the mobile app, then see the contact page for the support address currently listed in existing materials. Its monitoring has not been verified, and no response time is promised.",
        link: { href: "/contact", label: "View contact information" },
      },
      {
        question: "Are the app and service categories available everywhere?",
        answer:
          "This site does not confirm geographic coverage. Property listings and service-provider availability depend on what is currently present in the app and the relevant service coverage.",
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <InfoPage
      eyebrow="Frequently asked questions"
      title="Answers for your next step."
      intro="Learn what Get Keja supports in the mobile app, what depends on your role, and where availability is not guaranteed."
    >
      <div className="p3d-page p3d-faq">
        <div className="p3d-faq-intro">
          <span>
            <HelpCircle size={20} aria-hidden="true" />
          </span>
          <p>
            These answers describe supported app workflows, not a promise that
            every listing, provider, or service is currently available.
          </p>
          <Link href="/features" className="p3d-link">
            Explore features <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <nav className="p3d-faq-index" aria-label="FAQ topics">
          {faqGroups.map(({ id, title }) => (
            <a key={id} href={`#${id}`}>
              {title}
            </a>
          ))}
        </nav>

        <div className="p3d-faq-groups">
          {faqGroups.map(({ id, title, questions }) => (
            <section
              className="p3d-faq-group"
              id={id}
              key={id}
              aria-labelledby={`${id}-title`}
            >
              <h2 id={`${id}-title`}>{title}</h2>
              <div className="p3d-faq-list">
                {questions.map(({ question, answer, link }) => (
                  <details key={question}>
                    <summary>{question}</summary>
                    <div className="p3d-faq-answer">
                      <p>{answer}</p>
                      {link && (
                        <Link className="p3d-link" href={link.href}>
                          {link.label}{" "}
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <section className="p3d-faq-cta" aria-labelledby="faq-cta-title">
          <div>
            <p className="p3d-eyebrow">Keep exploring</p>
            <h2 id="faq-cta-title">Still deciding what to do next?</h2>
          </div>
          <div className="p3d-link-row">
            <Link href="/how-it-works" className="p3d-link">
              How it works <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/contact" className="p3d-link">
              Contact information <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/download" className="p3d-link">
              App availability <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </InfoPage>
  );
}
