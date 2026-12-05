import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Smartphone, Store } from "lucide-react";
import { DownloadLinks, InfoPage } from "@/components/marketing-site";
import { getPublicPageMetadata } from "@/lib/site-config";

export const metadata = getPublicPageMetadata(
  "Get the app | Get Keja",
  "Get the current status of official Get Keja app downloads and learn where property and service workflows take place.",
  "/download",
);

const platforms = [
  {
    name: "Android",
    store: "Google Play",
    instruction:
      "Use the official Google Play listing when its verified link is published. Do not install an APK from an unofficial source.",
  },
  {
    name: "iPhone and iPad",
    store: "Apple App Store",
    instruction:
      "Use the official Apple App Store listing when its verified link is published. No store destination is currently confirmed here.",
  },
];

export default function DownloadPage() {
  return (
    <InfoPage
      eyebrow="Get the app"
      title="Continue your Get Keja journey on mobile."
      intro="Get Keja is a mobile platform. Customers and providers use the app for property discovery, property-related workflows, and home-service requests."
    >
      <div className="p3d-page p3d-download">
        <section
          className="p3d-download-status"
          aria-labelledby="download-status-title"
        >
          <div className="p3d-download-copy">
            <p className="p3d-eyebrow">Official app availability</p>
            <h2 id="download-status-title">
              Official download links are not available yet.
            </h2>
            <p>
              We could not verify an official Google Play or Apple App Store
              destination in the repository or current site configuration. We
              will show the official links here when they are confirmed.
            </p>
            <div className="p3d-download-reminder">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>
                For your safety, wait for an official store link. This page does
                not provide APK files or third-party download links.
              </span>
            </div>
          </div>
          <div className="p3d-download-art">
            <Image
              src="/illustrations/hero-property-discovery.svg"
              alt="Get Keja platform illustration, not an app screenshot"
              fill
              sizes="(max-width: 760px) 100vw, 42vw"
            />
            <span>Illustration — not an app screenshot</span>
          </div>
        </section>

        <section
          className="p3d-platform-section"
          aria-labelledby="download-platform-title"
        >
          <div className="p3d-section-heading">
            <p className="p3d-eyebrow">Platform-specific guidance</p>
            <h2 id="download-platform-title">
              Choose the official store for your device.
            </h2>
            <p>
              These are instructions only; neither store currently has a
              verified Get Keja download link on this website.
            </p>
          </div>
          <div className="p3d-platform-grid">
            {platforms.map(({ name, store: storeName, instruction }) => (
              <article className="p3d-platform-card" key={name}>
                <span className="p3d-platform-icon">
                  <Store size={20} aria-hidden="true" />
                </span>
                <div>
                  <p className="p3d-eyebrow">{name}</p>
                  <h3>{storeName}</h3>
                  <p>{instruction}</p>
                  <span className="p3d-platform-status">
                    Official link not published
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section
          className="p3d-download-how"
          aria-labelledby="download-how-title"
        >
          <span className="p3d-download-how-icon">
            <Smartphone size={22} aria-hidden="true" />
          </span>
          <div>
            <p className="p3d-eyebrow">What to expect in the app</p>
            <h2 id="download-how-title">
              The website explains Get Keja; the app is where you use it.
            </h2>
            <p>
              Explore property listings and supported property workflows, or
              browse home-service categories and submit a request. Access and
              next steps depend on your role, applicable eligibility, provider
              participation, and current availability.
            </p>
          </div>
        </section>

        <div className="p3d-download-links">
          <div>
            <p className="p3d-eyebrow">No unverified destinations</p>
            <h2>Official app-store links will be added when confirmed.</h2>
          </div>
          <DownloadLinks />
        </div>

        <section className="p3d-download-next">
          <div>
            <p className="p3d-eyebrow">While you wait</p>
            <h2>Learn more about the platform.</h2>
          </div>
          <div className="p3d-link-row">
            <Link href="/features" className="p3d-link">
              Explore features <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/how-it-works" className="p3d-link">
              How it works <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link href="/faq" className="p3d-link">
              Read FAQs <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </InfoPage>
  );
}
