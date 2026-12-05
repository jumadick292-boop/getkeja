import { WorkspaceHeading } from "@/components/admin-workspace";
import Link from "next/link";

export default function ReportsPage() {
  return (
    <>
      <WorkspaceHeading
        eyebrow="Operations"
        title="Reports"
        description="Report management is not available in the moderation workspace yet."
      />
      <section className="workspace-panel moderator-placeholder">
        <div className="workspace-panel-heading">
          <div>
            <h2>Reporting is not implemented</h2>
            <p>No reporting API is connected to this workspace.</p>
          </div>
        </div>
        <p className="workspace-empty">
          This page is a placeholder. It does not display simulated reports or
          fabricated operational data.
        </p>
        <div className="moderator-placeholder-action">
          <Link
            className="workspace-inline-link"
            href="/admin/moderation/listings"
          >
            Go to listing review queue
          </Link>
        </div>
      </section>
    </>
  );
}
