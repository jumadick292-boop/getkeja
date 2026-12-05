import Link from "next/link";
import {
  ArrowRight,
  CircleCheck,
  CircleHelp,
  Clock3,
  CreditCard,
  History,
  Wallet,
} from "lucide-react";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Get Keja Wallet | Get Keja",
  "Learn how Get Keja Wallet in Kenya separates available and pending funds, supports M-Pesa STK and Pesapal funding, and pays eligible invoices.",
  "/features/wallet",
);

const walletSteps = [
  {
    title: "View your wallet",
    description:
      "Check available funds, pending funds, and recent wallet activity in the authenticated app.",
    icon: Wallet,
  },
  {
    title: "Add money",
    description:
      "Choose M-Pesa STK or Pesapal, complete the provider's payment flow, and check the funding status in the app.",
    icon: CreditCard,
  },
  {
    title: "Pay an eligible invoice",
    description:
      "Review an invoice shown as eligible and confirm payment using available wallet funds.",
    icon: CircleCheck,
  },
  {
    title: "Track activity",
    description:
      "Return to wallet activity to review transactions and the status information available for them.",
    icon: History,
  },
];

const walletQuestions = [
  {
    question: "How do I add money?",
    answer:
      "In the Get Keja app, open Wallet, choose Add Money, select a supported method, enter the requested details, and complete the payment with the provider. Check the funding status in the app; confirmation timing can vary.",
  },
  {
    question: "Which funding methods are supported?",
    answer:
      "The customer wallet supports M-Pesa STK Push and Pesapal hosted checkout. Paybill and Till are not supported wallet-funding methods.",
  },
  {
    question: "Why is my payment pending?",
    answer:
      "The app may be waiting for provider confirmation. Check the funding status in Wallet; the website cannot confirm an individual payment or promise a processing time.",
  },
  {
    question: "What happens if funding fails?",
    answer:
      "The funding attempt can show an unsuccessful outcome in the app. Check its status and any information shown there. This page does not promise a refund or specify a provider resolution timeline.",
  },
  {
    question: "Can I pay any invoice?",
    answer:
      "No. Only invoices the app identifies as eligible for your account are available in the wallet payment flow. Eligibility and supported invoices can vary; do not assume every rent, property, or service invoice can be paid this way.",
  },
  {
    question: "What if my available balance is too low?",
    answer:
      "The app checks available funds before payment and the server validates the balance when you confirm. Pending funds are not available for invoice payment.",
  },
  {
    question: "Can I use pending funds to pay an invoice?",
    answer:
      "No. Invoice payment uses available wallet funds. Pending funds are displayed separately and are not spendable available funds.",
  },
  {
    question: "Does switching roles combine wallet balances?",
    answer:
      "No. The customer wallet belongs to the authenticated customer account. Changing an active role does not combine balances or transfer wallet ownership.",
  },
  {
    question: "How can I get help?",
    answer:
      "Review the status and information in the app, then see the Contact page for the support address currently listed. Monitoring and response times have not been verified.",
  },
];

export default function WalletFeaturePage() {
  return (
    <div className="wallet-feature-page">
      <section className="wallet-feature-hero" aria-labelledby="wallet-title">
        <div className="wallet-feature-hero-inner">
          <div className="wallet-feature-hero-copy">
            <p className="wallet-feature-eyebrow">Get Keja Wallet</p>
            <h1 id="wallet-title">Your money. Your Get Keja Wallet.</h1>
            <p className="wallet-feature-lead">
              In the authenticated Get Keja app, view available and pending
              funds, add money through supported payment methods, and follow
              wallet transaction activity.
            </p>
            <div className="wallet-feature-actions">
              <Link
                className="wallet-feature-button wallet-feature-button-primary"
                href="/features"
              >
                Explore Get Keja <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                className="wallet-feature-button wallet-feature-button-outline"
                href="/download"
              >
                App download information
              </Link>
            </div>
            <p className="wallet-feature-note">
              Wallet actions take place in the signed-in mobile app. Official
              app-store links are not published on this website yet.
            </p>
          </div>
          <div
            className="wallet-concept"
            role="img"
            aria-label="Illustrative wallet concept showing separate available and pending balances and recent activity; not an app screenshot"
          >
            <div className="wallet-concept-top">
              <span className="wallet-concept-icon">
                <Wallet size={19} aria-hidden="true" />
              </span>
              <span>WALLET OVERVIEW</span>
              <span className="wallet-concept-kes">KES</span>
            </div>
            <div className="wallet-concept-balance">
              <span>Available balance</span>
              <strong>••••••</strong>
            </div>
            <div className="wallet-concept-pending">
              <Clock3 size={15} aria-hidden="true" />
              <span>Pending funds shown separately</span>
            </div>
            <div className="wallet-concept-divider" />
            <div className="wallet-concept-activity">
              <span className="wallet-concept-activity-icon">
                <History size={16} aria-hidden="true" />
              </span>
              <span>
                <strong>Wallet activity</strong>
                <small>Track payment status in the app</small>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </div>
            <span className="wallet-concept-caption">
              Illustrative concept — not a Get Keja app screenshot
            </span>
          </div>
        </div>
      </section>

      <main className="wallet-feature-main">
        <section
          className="wallet-feature-section wallet-overview-section"
          aria-labelledby="wallet-overview-title"
        >
          <div className="wallet-feature-section-heading">
            <p className="wallet-feature-eyebrow">A clearer wallet view</p>
            <h2 id="wallet-overview-title">
              Know what is available and what is still pending.
            </h2>
            <p>
              Get Keja Wallet is an in-app customer wallet for viewing balances
              and transaction activity. Available and pending funds are
              displayed separately.
            </p>
          </div>
          <div className="wallet-balance-grid">
            <article className="wallet-balance-card wallet-balance-available">
              <span className="wallet-balance-icon">
                <CircleCheck size={19} aria-hidden="true" />
              </span>
              <h3>Available funds</h3>
              <p>
                Funds shown as available can be used toward invoices the app
                identifies as eligible, subject to server-side validation.
              </p>
            </article>
            <article className="wallet-balance-card wallet-balance-pending">
              <span className="wallet-balance-icon">
                <Clock3 size={19} aria-hidden="true" />
              </span>
              <h3>Pending funds</h3>
              <p>
                Pending funds are not spendable available funds. A payment
                attempt remains subject to provider confirmation.
              </p>
            </article>
          </div>
        </section>

        <section
          className="wallet-feature-section wallet-funding-section"
          aria-labelledby="wallet-funding-title"
        >
          <div className="wallet-feature-section-heading">
            <p className="wallet-feature-eyebrow">Adding money</p>
            <h2 id="wallet-funding-title">
              Choose a supported payment method and follow its status.
            </h2>
            <p>
              Select a method in Wallet, enter the details requested, complete
              the provider payment, then check the funding attempt in the app.
              Confirmation is not guaranteed to be instant.
            </p>
          </div>
          <div className="wallet-method-grid">
            <article className="wallet-method-card">
              <span className="wallet-method-mark wallet-method-mpesa">M</span>
              <div>
                <h3>M-Pesa STK Push</h3>
                <p>
                  Enter a valid Kenyan phone number and approve the payment
                  prompt on your phone.
                </p>
              </div>
            </article>
            <article className="wallet-method-card">
              <span className="wallet-method-mark wallet-method-pesapal">
                P
              </span>
              <div>
                <h3>Pesapal</h3>
                <p>
                  Continue through Pesapal hosted checkout, then return to the
                  app to follow the funding status.
                </p>
              </div>
            </article>
          </div>
        </section>

        <section
          className="wallet-feature-section wallet-invoice-section"
          aria-labelledby="wallet-invoice-title"
        >
          <div className="wallet-invoice-copy">
            <p className="wallet-feature-eyebrow">Paying invoices</p>
            <h2 id="wallet-invoice-title">
              Use available funds for invoices shown as eligible.
            </h2>
            <p>
              The app presents invoices eligible for your account. Review the
              invoice and confirm the payment in the app; the server validates
              ownership, eligibility, outstanding amount, and available balance.
            </p>
            <p className="wallet-feature-caveat">
              Not every rental, property, service, or marketplace invoice is
              necessarily supported. Pending funds do not count toward available
              balance, and an insufficient available balance blocks payment.
            </p>
            <Link className="wallet-feature-text-link" href="/faq#wallet">
              Wallet FAQs <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="wallet-invoice-illustration" aria-hidden="true">
            <span className="wallet-invoice-art-icon">
              <CreditCard size={24} />
            </span>
            <span className="wallet-invoice-art-line wallet-invoice-art-line-long" />
            <span className="wallet-invoice-art-line" />
            <span className="wallet-invoice-art-line wallet-invoice-art-line-short" />
            <span className="wallet-invoice-art-check">
              <CircleCheck size={20} />
            </span>
            <small>Illustrative payment flow</small>
          </div>
        </section>

        <section
          className="wallet-feature-section wallet-activity-section"
          aria-labelledby="wallet-activity-title"
        >
          <div className="wallet-feature-section-heading">
            <p className="wallet-feature-eyebrow">Transaction activity</p>
            <h2 id="wallet-activity-title">
              Follow wallet activity and the status information available.
            </h2>
            <p>
              Review wallet transactions in the app. Funding attempts may show
              as pending while awaiting provider confirmation, successful after
              confirmation, or unsuccessful when they do not complete.
            </p>
          </div>
          <div className="wallet-status-grid">
            <article>
              <span className="wallet-status-dot wallet-status-pending" />
              <h3>Pending</h3>
              <p>Provider confirmation is still awaited.</p>
            </article>
            <article>
              <span className="wallet-status-dot wallet-status-success" />
              <h3>Successful</h3>
              <p>Confirmed funding is reflected in the wallet balance.</p>
            </article>
            <article>
              <span className="wallet-status-dot wallet-status-failed" />
              <h3>Unsuccessful</h3>
              <p>The attempt did not complete successfully.</p>
            </article>
          </div>
          <p className="wallet-feature-note wallet-activity-note">
            Transaction details and provider references can vary. A provider
            reference or receipt is not available for every wallet entry.
          </p>
        </section>

        <section
          className="wallet-feature-section wallet-boundaries-section"
          aria-labelledby="wallet-boundaries-title"
        >
          <div className="wallet-boundaries-icon">
            <CircleHelp size={22} aria-hidden="true" />
          </div>
          <div>
            <p className="wallet-feature-eyebrow">
              Your account, your boundaries
            </p>
            <h2 id="wallet-boundaries-title">
              Wallet access follows the account and its permissions.
            </h2>
            <p>
              This page describes the authenticated customer wallet. Switching
              active roles does not combine balances or transfer wallet
              ownership. Property-management roles do not automatically own a
              customer or property wallet, and this feature does not offer
              wallet transfers, provider withdrawals, or payouts.
            </p>
          </div>
        </section>

        <section
          className="wallet-feature-section wallet-steps-section"
          aria-labelledby="wallet-steps-title"
        >
          <div className="wallet-feature-section-heading">
            <p className="wallet-feature-eyebrow">How it works</p>
            <h2 id="wallet-steps-title">Four steps, inside the app.</h2>
          </div>
          <ol className="wallet-steps-grid">
            {walletSteps.map(({ title, description, icon: Icon }, index) => (
              <li key={title}>
                <span className="wallet-step-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="wallet-step-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          className="wallet-feature-section wallet-faq-section"
          id="wallet-faq"
          aria-labelledby="wallet-faq-title"
        >
          <div className="wallet-feature-section-heading">
            <p className="wallet-feature-eyebrow">Wallet FAQs</p>
            <h2 id="wallet-faq-title">
              A few things to know before using your wallet.
            </h2>
          </div>
          <div className="wallet-faq-list">
            {walletQuestions.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
          <p className="wallet-faq-contact">
            Need more information? Visit the{" "}
            <Link href="/contact">Contact page</Link>. The support address is
            listed there; monitoring and response times have not been verified.
          </p>
        </section>
      </main>

      <section
        className="wallet-feature-cta"
        aria-labelledby="wallet-cta-title"
      >
        <div>
          <p className="wallet-feature-eyebrow">Continue on mobile</p>
          <h2 id="wallet-cta-title">Explore Get Keja and its app workflows.</h2>
          <p>
            Wallet features are available in the signed-in app. Official store
            destinations have not been published on this website.
          </p>
        </div>
        <Link
          className="wallet-feature-button wallet-feature-button-light"
          href="/download"
        >
          App download information <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
