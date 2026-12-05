"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardCheck, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

type QueueCountResponse = {
  items: unknown[];
  total: number;
  limit: number;
  offset: number;
};

function dashboardError(status: number): string {
  if (status === 401)
    return "Your session has expired. Sign in again to continue.";
  if (status === 403)
    return "You do not have permission to view moderation metrics.";
  if (status >= 500)
    return "The moderation service is unavailable. Try again shortly.";
  return "Unable to load the pending-review count.";
}

export default function DashboardPage() {
  const { accessToken } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  const [countState, setCountState] = useState<
    | { key: string; kind: "loading" }
    | { key: string; kind: "loaded"; count: number }
    | { key: string; kind: "error"; message: string }
  >({ key: "", kind: "loading" });
  const requestKey = `${accessToken ?? ""}:${reloadKey}`;

  useEffect(() => {
    let active = true;
    void apiFetch<QueueCountResponse>(
      "/landlord/moderation/queue?status=pending_review&limit=1&offset=0",
      {},
      accessToken ?? undefined,
    ).then((result) => {
      if (!active) return;
      if (result.ok) {
        setCountState({
          key: requestKey,
          kind: "loaded",
          count: result.data.total,
        });
      } else {
        setCountState({
          key: requestKey,
          kind: "error",
          message: dashboardError(result.status),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [accessToken, reloadKey, requestKey]);

  const currentState =
    countState.key === requestKey
      ? countState
      : { key: requestKey, kind: "loading" as const };
  const loading = currentState.kind === "loading";
  const error = currentState.kind === "error" ? currentState.message : null;
  const pending = currentState.kind === "loaded" ? currentState.count : null;

  return (
    <section className="moderator-dashboard">
      <header className="moderator-dashboard-heading">
        <p className="workspace-eyebrow">Moderator workspace</p>
        <h1>Overview</h1>
        <p>
          Review the live pending-listing workload and continue moderation
          securely.
        </p>
      </header>

      <section
        aria-labelledby="pending-heading"
        className="moderator-overview-grid"
      >
        <article className="moderator-overview-card moderator-queue-overview">
          <div className="moderator-overview-icon">
            <ClipboardCheck size={19} aria-hidden="true" />
          </div>
          <div className="moderator-overview-copy">
            <p>Current workload</p>
            <h2 id="pending-heading">Pending listing reviews</h2>
            {loading && <p role="status">Loading pending-review count…</p>}
            {error && (
              <div role="alert" className="moderator-overview-error">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                >
                  Try again
                </button>
              </div>
            )}
            {!loading && !error && pending === 0 && (
              <p>No listings are currently awaiting review.</p>
            )}
            {!loading && !error && pending !== null && pending > 0 && (
              <p className="moderator-overview-count">{pending}</p>
            )}
          </div>
          <Link
            className="moderator-overview-link"
            href="/admin/moderation/listings"
          >
            Open listing queue <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>

        <article className="moderator-overview-card moderator-audit-overview">
          <div className="moderator-overview-icon">
            <ShieldCheck size={19} aria-hidden="true" />
          </div>
          <div className="moderator-overview-copy">
            <p>Decision records</p>
            <h2>Every decision is audit-logged</h2>
            <p>
              Approval and rejection decisions are retained with their review
              history. Records are read-only.
            </p>
          </div>
          <Link
            className="moderator-overview-link"
            href="/admin/moderation/history"
          >
            Review history <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>
      </section>
    </section>
  );
}
