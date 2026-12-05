import Link from "next/link";
import {
  ArrowRight,
  CircleHelp,
  Mail,
  MessageCircle,
  ShieldAlert,
} from "lucide-react";
import { InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Contact | Get Keja",
  "Find the contact information currently listed for Get Keja and guidance for app, property, and service questions.",
  "/contact",
);

export default function ContactPage() {
  return (
    <InfoPage
      eyebrow="Contact and support"
      title="How can we point you in the right direction?"
      intro="Get Keja is a mobile platform. If you have a question about using the app, property activity, or a service request, review the support information below."
    >
      <div className="p3d-page p3d-contact">
        <section className="p3d-contact-intro" aria-labelledby="contact-guide">
          <span className="p3d-contact-intro-icon">
            <MessageCircle size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="p3d-eyebrow">Help with the app</p>
            <h2 id="contact-guide">Start with the workflow in the app.</h2>
            <p>
              For account, property, or service-request questions, use the
              relevant information available in the Get Keja app, then contact
              the listed support address if you still need help. For general
              questions about the platform, you can also use that address.
              Contact monitoring and response times have not been verified.
            </p>
          </div>
        </section>

        <section
          className="p3d-contact-methods"
          aria-label="Listed contact details"
        >
          <article className="p3d-contact-card">
            <span className="p3d-contact-icon">
              <Mail size={20} aria-hidden="true" />
            </span>
            <p className="p3d-eyebrow">
              Email address listed in app and website
            </p>
            <h2>support@getkeja.com</h2>
            <p>
              This address is present in the repository’s existing public
              materials. Whether it is monitored or able to receive messages has
              not been confirmed.
            </p>
            <a className="p3d-contact-link" href="mailto:support@getkeja.com">
              Compose an email <ArrowRight size={15} aria-hidden="true" />
            </a>
          </article>

          <article className="p3d-contact-card p3d-contact-unverified">
            <span className="p3d-contact-icon">
              <CircleHelp size={20} aria-hidden="true" />
            </span>
            <p className="p3d-eyebrow">Help centre</p>
            <h2>Destination not verified</h2>
            <p>
              The help-centre address listed in existing materials could not be
              reached from this environment during verification. We are not
              presenting it as an active support link.
            </p>
            <span className="p3d-contact-url">help.getkeja.com</span>
          </article>
        </section>

        <aside
          className="p3d-safety-note"
          aria-label="Sensitive information warning"
        >
          <span>
            <ShieldAlert size={20} aria-hidden="true" />
          </span>
          <div>
            <h2>Keep sensitive information private.</h2>
            <p>
              Do not send passwords, one-time codes, payment-card information,
              or other secrets in an email. For property or service concerns,
              share only non-sensitive details needed to explain the issue.
            </p>
          </div>
        </aside>

        <section className="p3d-contact-next">
          <div>
            <p className="p3d-eyebrow">More information</p>
            <h2>Find answers about the app and its workflows.</h2>
          </div>
          <div className="p3d-link-row">
            <Link href="/faq" className="p3d-link">
              Read the FAQs <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/features" className="p3d-link">
              Explore features <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </InfoPage>
  );
}
