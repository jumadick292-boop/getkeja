"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Building2, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import type { ModerationQueueItem } from "../moderation-types";
import { ListingReviewPanel } from "./[listingId]/page";

const PAGE_SIZE = 10;

type QueueResponse = {
  items: ModerationQueueItem[];
  total: number;
  limit: number;
  offset: number;
};

function requestError(status: number, message: string): string {
  if (status === 401)
    return "Your session has expired. Sign in again to continue.";
  if (status === 403)
    return "You do not have permission to view the moderation queue.";
  if (status === 422) return `The queue request was rejected: ${message}`;
  if (status >= 500)
    return "The moderation service is unavailable. Try again shortly.";
  return message || "Unable to load the moderation queue.";
}

function formatPrice(
  amount: number | null,
  currency: string | null,
  frequency: string | null,
): string {
  if (amount === null) return "Price not provided";
  const formatted = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currency ? `${currency} ` : ""}${formatted}${frequency ? ` / ${frequency}` : ""}`;
}

function ageLabel(createdAt: string): string {
  const timestamp = new Date(createdAt).getTime();
  if (Number.isNaN(timestamp)) return "Submission time unavailable";
  const elapsed = Math.max(0, Date.now() - timestamp);
  const hours = Math.floor(elapsed / 3_600_000);
  if (hours < 1) return "Less than 1h";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function ListingsPage() {
  const { accessToken } = useAuth();
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    null,
  );
  const [queueState, setQueueState] = useState<
    | { key: string; kind: "loading" }
    | { key: string; kind: "loaded"; data: QueueResponse }
    | { key: string; kind: "error"; message: string }
  >({ key: "", kind: "loading" });
  const requestKey = `${accessToken ?? ""}:${offset}:${reloadKey}`;

  useEffect(() => {
    let active = true;
    void apiFetch<QueueResponse>(
      `/landlord/moderation/queue?status=pending_review&limit=${PAGE_SIZE}&offset=${offset}`,
      {},
      accessToken ?? undefined,
    ).then((result) => {
      if (!active) return;
      if (result.ok) {
        setQueueState({ key: requestKey, kind: "loaded", data: result.data });
      } else {
        setQueueState({
          key: requestKey,
          kind: "error",
          message: requestError(result.status, result.message),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [accessToken, offset, requestKey]);

  const currentState =
    queueState.key === requestKey
      ? queueState
      : { key: requestKey, kind: "loading" as const };
  const loading = currentState.kind === "loading";
  const error = currentState.kind === "error" ? currentState.message : null;
  const items = currentState.kind === "loaded" ? currentState.data.items : [];
  const page = currentState.kind === "loaded" ? currentState.data : null;
  const total = page?.total ?? null;
  const hasPrevious = offset > 0;
  const hasNext = page !== null && offset + page.limit < page.total;

  return (
    <div className="workbench-page">
      <header className="workbench-page-heading">
        <div>
          <p className="workspace-eyebrow">Review queue</p>
          <h1>Listing moderation</h1>
          <p>
            Review pending submissions against platform requirements. Confirmed
            decisions are retained in the moderation history.
          </p>
        </div>
        <Link
          href="/admin/moderation/history"
          className="workspace-button workspace-button-secondary"
        >
          Review history
        </Link>
      </header>
      <div
        className={`moderator-workbench ${selectedListingId ? "has-selection" : ""}`}
      >
        <aside className="workbench-queue" aria-label="Pending listing queue">
          <header className="workbench-queue-header">
            <div className="workbench-queue-title">
              <span className="workbench-queue-icon">
                <Building2 size={16} aria-hidden="true" />
              </span>
              <div>
                <h2>Listings</h2>
                <p>Pending review</p>
              </div>
            </div>
            <button
              type="button"
              className="workbench-refresh"
              aria-label="Refresh pending listing queue"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
          </header>
          <div className="workbench-queue-caption">
            <div>
              <h3>Awaiting review</h3>
              <p>
                {total === null
                  ? "Submissions from the moderation queue"
                  : `${total} ${total === 1 ? "listing" : "listings"} submitted`}
              </p>
            </div>
            <span aria-label={`${total ?? "Unknown"} pending listings`}>
              {total ?? "—"}
            </span>
          </div>
          {loading && (
            <p className="workbench-state" role="status">
              Loading pending listings…
            </p>
          )}
          {error && (
            <div className="workbench-state workbench-state-error" role="alert">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Try again
              </button>
            </div>
          )}
          {!loading && !error && total === 0 && (
            <p className="workbench-state">
              There are no listings awaiting review.
            </p>
          )}
          {!loading && !error && items.length > 0 && (
            <ul className="workbench-list">
              {items.map((item) => {
                const selected = selectedListingId === item.listingId;
                return (
                  <li key={item.listingId}>
                    <button
                      type="button"
                      className={`workbench-listing-card ${selected ? "is-selected" : ""}`}
                      aria-pressed={selected}
                      onClick={() => setSelectedListingId(item.listingId)}
                    >
                      <span className="workbench-thumbnail" aria-hidden="true">
                        <Building2 size={19} />
                      </span>
                      <span className="workbench-listing-copy">
                        <span className="workbench-listing-title">
                          {item.title}
                        </span>
                        <span className="workbench-listing-price">
                          {formatPrice(
                            item.advertisedAmount ?? item.rentAmount,
                            item.advertisedCurrency,
                            item.pricingFrequency,
                          )}
                        </span>
                        <span className="workbench-listing-location">
                          {item.propertyTitle}
                          {item.city ? ` · ${item.city}` : ""}
                          {item.county && item.county !== item.city
                            ? `, ${item.county}`
                            : ""}
                        </span>
                        <span className="workbench-listing-meta">
                          <span className="workbench-pending-pill">
                            Pending review
                          </span>
                          <span>{ageLabel(item.createdAt)}</span>
                        </span>
                      </span>
                    </button>
                    <Link
                      className="workbench-open-link"
                      href={`/admin/moderation/listings/${encodeURIComponent(item.listingId)}`}
                      aria-label={`Open full review for ${item.title}`}
                    >
                      Review listing
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {!loading && !error && items.length > 0 && (
            <footer className="workbench-pagination">
              <span>
                {offset + 1}–{Math.min(offset + items.length, total ?? 0)} of{" "}
                {total}
              </span>
              <div>
                <button
                  type="button"
                  disabled={!hasPrevious || loading}
                  onClick={() =>
                    setOffset((current) => Math.max(0, current - PAGE_SIZE))
                  }
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={!hasNext || loading}
                  onClick={() =>
                    setOffset((current) => current + (page?.limit ?? PAGE_SIZE))
                  }
                >
                  Next
                </button>
              </div>
            </footer>
          )}
        </aside>

        <section className="workbench-detail">
          {selectedListingId ? (
            <ListingReviewPanel
              listingId={selectedListingId}
              embedded
              onBackToQueue={() => setSelectedListingId(null)}
              onDecisionCommitted={() => setReloadKey((key) => key + 1)}
            />
          ) : (
            <div className="workbench-detail-empty">
              <span>
                <Building2 size={24} aria-hidden="true" />
              </span>
              <h1>Moderation workbench</h1>
              <p>
                Select a pending listing to review its details, server-provided
                publication checks, history and available decisions.
              </p>
              <p>Decisions are recorded in the moderation audit history.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
