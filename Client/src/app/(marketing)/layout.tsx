import type { ReactNode } from "react";
import { MarketingFooter, MarketingHeader } from "@/components/marketing-site";

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="marketing-site">
      <a className="marketing-skip-link" href="#main-content">
        Skip to main content
      </a>
      <MarketingHeader />
      <div id="main-content" tabIndex={-1}>
        {children}
      </div>
      <MarketingFooter />
    </div>
  );
}
