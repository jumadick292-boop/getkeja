"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import {
  formatAmount,
  formatDate,
  moderationError,
  publicationIssues,
} from "../../moderation-display";
import type {
  ModerationDetail,
  ModerationQueueItem,
  ModerationReview,
} from "../../moderation-types";

type QueueResponse = {
  items: ModerationQueueItem[];
  total: number;
  limit: number;
  offset: number;
};

function isPending(detail: ModerationDetail | null): boolean {
  return detail?.listing.status === "pending_review";
}

function listingImageUrls(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images.filter((image): image is string => {
    if (typeof image !== "string" || image.trim() === "") return false;
    try {
      const url = new URL(image, "https://getkeja.invalid");
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  });
}

function metadataEntries(
  values: Record<string, unknown> | null | undefined,
): Array<{ label: string; value: string }> {
  if (!values) return [];
  return Object.entries(values).flatMap(([key, value]) => {
    const displayValue = Array.isArray(value)
      ? value
          .filter(
            (item): item is string | number | boolean =>
              typeof item === "string" ||
              typeof item === "number" ||
              typeof item === "boolean",
          )
          .join(", ")
      : typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"
        ? String(value)
        : "";
    if (!displayValue.trim()) return [];
    return [
      {
        label: key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " "),
        value: displayValue,
      },
    ];
  });
}

function ReviewList({ reviews }: { reviews: ModerationReview[] }) {
  if (reviews.length === 0) {
    return <p>No moderation decisions have been recorded for this listing.</p>;
  }
  return (
    <ol className="space-y-3">
      {reviews.map((review) => (
        <li key={review.id} className="rounded border p-3">
          <p className="font-medium capitalize">{review.decision}</p>
          <p className="text-sm">Reviewer ID: {review.reviewerId}</p>
          <p className="text-sm">Recorded: {formatDate(review.createdAt)}</p>
          {review.reason && (
            <p className="mt-1 text-sm">Reason: {review.reason}</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Review ID: {review.id}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function ListingReviewPanel({
  listingId: forcedListingId,
  embedded = false,
  onBackToQueue,
  onDecisionCommitted,
}: {
  listingId?: string;
  embedded?: boolean;
  onBackToQueue?: () => void;
  onDecisionCommitted?: () => void;
}) {
  const params = useParams<{ listingId: string }>();
  const routeId =
    forcedListingId ??
    (Array.isArray(params.listingId) ? params.listingId[0] : params.listingId);
  const { accessToken } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  const [detailState, setDetailState] = useState<
    | { key: string; kind: "loading" }
    | { key: string; kind: "loaded"; detail: ModerationDetail }
    | { key: string; kind: "error"; message: string }
  >({ key: "", kind: "loading" });
  const [decisionError, setDecisionError] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [success, setSuccess] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [reasonState, setReasonState] = useState({ key: "", value: "" });
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const requestKey = `${accessToken ?? ""}:${routeId ?? ""}:${reloadKey}`;
  const listingKey = `${accessToken ?? ""}:${routeId ?? ""}`;

  useEffect(() => {
    if (!routeId) return;
    let active = true;
    void apiFetch<ModerationDetail>(
      `/landlord/moderation/listings/${encodeURIComponent(routeId)}`,
      {},
      accessToken ?? undefined,
    ).then((result) => {
      if (!active) return;
      if (result.ok) {
        setDetailState({
          key: requestKey,
          kind: "loaded",
          detail: result.data,
        });
      } else {
        setDetailState({
          key: requestKey,
          kind: "error",
          message: moderationError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [accessToken, requestKey, routeId]);

  const currentState =
    detailState.key === requestKey
      ? detailState
      : { key: requestKey, kind: "loading" as const };
  const loading = currentState.kind === "loading";
  const loadError = !routeId
    ? "A listing identifier is required."
    : currentState.kind === "error"
      ? currentState.message
      : null;
  const detail = currentState.kind === "loaded" ? currentState.detail : null;
  const loadedId = detail?.listing.id ?? null;
  const reason = reasonState.key === requestKey ? reasonState.value : "";
  const submitting = submittingKey === requestKey;

  const submitDecision = async (decision: "approve" | "reject") => {
    if (!detail || !loadedId || loadedId !== routeId || submitting) return;
    const listingId = loadedId;
    const trimmedReason = reason.trim();
    if (decision === "reject" && !trimmedReason) {
      setDecisionError({
        key: listingKey,
        message: "Enter a rejection reason before continuing.",
      });
      return;
    }

    const verb = decision === "approve" ? "approve" : "reject";
    const confirmation =
      decision === "approve"
        ? `Approve “${detail.listing.title}” (${listingId})?`
        : `Reject “${detail.listing.title}” (${listingId}) with the reason: “${trimmedReason}”?`;
    if (!window.confirm(confirmation)) return;

    setSubmittingKey(requestKey);
    setDecisionError(null);
    setSuccess(null);
    const result = await apiFetch<ModerationDetail["listing"]>(
      `/landlord/listings/${encodeURIComponent(listingId)}/moderation/${verb}`,
      {
        method: "POST",
        body:
          decision === "reject"
            ? JSON.stringify({ reason: trimmedReason })
            : "{}",
      },
      accessToken ?? undefined,
    );

    if (!result.ok) {
      let message = moderationError(result);
      if (result.status === 422) {
        const issues = publicationIssues(result.details);
        if (issues.length > 0) {
          message = `${message} ${issues.map((issue) => `${issue.code}: ${issue.message}`).join(" ")}`;
        }
      }
      setDecisionError({ key: listingKey, message });
      setSubmittingKey(null);
      if (result.status === 409) setReloadKey((key) => key + 1);
      return;
    }

    setSuccess({
      key: listingKey,
      message: `Listing ${decision === "approve" ? "approved" : "rejected"} successfully.`,
    });
    onDecisionCommitted?.();
    setReasonState({ key: requestKey, value: "" });
    setDetailState({ key: requestKey, kind: "loading" });
    const [refreshedQueue, refreshedDetail, refreshedHistory] =
      await Promise.all([
        apiFetch<QueueResponse>(
          "/landlord/moderation/queue?status=pending_review&limit=10&offset=0",
          {},
          accessToken ?? undefined,
        ),
        apiFetch<ModerationDetail>(
          `/landlord/moderation/listings/${encodeURIComponent(listingId)}`,
          {},
          accessToken ?? undefined,
        ),
        apiFetch<ModerationReview[]>(
          `/landlord/listings/${encodeURIComponent(listingId)}/moderation`,
          {},
          accessToken ?? undefined,
        ),
      ]);

    if (routeId === listingId) {
      if (refreshedDetail.ok) {
        setDetailState({
          key: requestKey,
          kind: "loaded",
          detail: {
            ...refreshedDetail.data,
            history: refreshedHistory.ok
              ? refreshedHistory.data
              : refreshedDetail.data.history,
          },
        });
      } else {
        setDetailState({
          key: requestKey,
          kind: "error",
          message:
            "The decision was saved, but listing details could not be refreshed. Reload before continuing.",
        });
      }
      if (!refreshedQueue.ok || !refreshedDetail.ok || !refreshedHistory.ok) {
        setDecisionError({
          key: listingKey,
          message:
            "The decision was saved, but some refreshed queue, listing, or history information could not be loaded.",
        });
      }
    }
    setSubmittingKey(null);
  };

  const visibleDetail = detail;
  const listing = visibleDetail?.listing;
  const property = visibleDetail?.property;
  const images = listingImageUrls(listing?.images);
  const features = metadataEntries(listing?.features);
  const amenities = metadataEntries(listing?.amenities);
  const issues = publicationIssues(visibleDetail?.publication.details);
  const visibleDecisionError =
    decisionError?.key === listingKey ? decisionError.message : null;
  const visibleSuccess = success?.key === listingKey ? success.message : null;

  return (
    <div
      className={`moderator-detail-view ${embedded ? "moderator-detail-embedded" : ""}`}
    >
      <section className="space-y-6">
        <header className="moderator-detail-header">
          <div>
            {embedded ? (
              <button
                className="moderator-back-to-queue"
                type="button"
                onClick={onBackToQueue}
              >
                Back to queue
              </button>
            ) : (
              <Link
                className="moderator-back-to-queue"
                href="/admin/moderation/listings"
              >
                Back to review queue
              </Link>
            )}
            <p className="moderator-detail-eyebrow">Selected listing</p>
            <h1>{listing?.title ?? "Listing review"}</h1>
            <p className="moderator-detail-id">Listing ID: {routeId}</p>
          </div>
          <div className="moderator-detail-header-actions">
            {listing && (
              <span
                className={`moderator-status-badge ${listing.status === "pending_review" ? "is-pending" : "is-complete"}`}
              >
                {listing.status.replaceAll("_", " ")}
              </span>
            )}
            {listing && (
              <Link
                className="moderator-history-link"
                href={`/admin/moderation/listings/${encodeURIComponent(listing.id)}/history`}
              >
                View history
              </Link>
            )}
          </div>
        </header>

        {loading && <p role="status">Loading listing details…</p>}
        {loadError && (
          <div
            role="alert"
            className="space-y-3 rounded border border-red-300 p-4"
          >
            <p>{loadError}</p>
            {loadError.includes("could not be found") ? (
              <Link className="underline" href="/admin/moderation/listings">
                Return to the moderation queue
              </Link>
            ) : (
              <button
                type="button"
                className="underline"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Try again
              </button>
            )}
          </div>
        )}
        {visibleSuccess && <p role="status">{visibleSuccess}</p>}
        {visibleDecisionError && <p role="alert">{visibleDecisionError}</p>}

        {visibleDetail && listing && (
          <div className="moderator-detail-sections">
            <section
              aria-labelledby="listing-summary-heading"
              className="moderator-detail-card moderator-listing-summary"
            >
              <div className="moderator-detail-card-heading">
                <h2 id="listing-summary-heading">Listing overview</h2>
                <span>Submitted {formatDate(listing.createdAt)}</span>
              </div>
              <p className="moderator-listing-description">
                {listing.description || "No listing description was provided."}
              </p>
              <dl className="moderator-listing-facts">
                <div>
                  <dt>Rent</dt>
                  <dd>
                    {formatAmount(listing.rentAmount)}
                    {listing.pricingFrequency
                      ? ` / ${listing.pricingFrequency}`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt>Deposit</dt>
                  <dd>{formatAmount(listing.depositAmount)}</dd>
                </div>
                <div>
                  <dt>Available from</dt>
                  <dd>{formatDate(listing.availableFrom)}</dd>
                </div>
                <div>
                  <dt>Available to</dt>
                  <dd>{formatDate(listing.availableTo)}</dd>
                </div>
                <div>
                  <dt>Furnished</dt>
                  <dd>{listing.furnished ? "Yes" : "No"}</dd>
                </div>
                <div>
                  <dt>Pet policy</dt>
                  <dd>{listing.petPolicy ?? "Not specified"}</dd>
                </div>
                <div>
                  <dt>Smoking allowed</dt>
                  <dd>{listing.smokingAllowed ? "Yes" : "No"}</dd>
                </div>
              </dl>
              <p className="moderator-listing-ids">
                Property ID: {listing.propertyId}
              </p>
            </section>

            {(features.length > 0 || amenities.length > 0) && (
              <section className="moderator-detail-card moderator-listing-metadata">
                <div className="moderator-detail-card-heading">
                  <h2>Features and amenities</h2>
                </div>
                <div className="moderator-metadata-groups">
                  {features.length > 0 && (
                    <div>
                      <h3>Features</h3>
                      <dl className="moderator-detail-facts">
                        {features.map(({ label, value }) => (
                          <div key={`feature-${label}`}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                  {amenities.length > 0 && (
                    <div>
                      <h3>Amenities</h3>
                      <dl className="moderator-detail-facts">
                        {amenities.map(({ label, value }) => (
                          <div key={`amenity-${label}`}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}
                </div>
              </section>
            )}

            {images.length > 0 && (
              <section
                aria-labelledby="listing-photos-heading"
                className="moderator-detail-card moderator-listing-photos"
              >
                <div className="moderator-detail-card-heading">
                  <h2 id="listing-photos-heading">Listing photos</h2>
                  <span>{images.length} provided</span>
                </div>
                <div className="moderator-photo-grid">
                  {images.map((image, index) => (
                    <Image
                      key={`${image}-${index}`}
                      src={image}
                      alt={`${listing.title} photo ${index + 1}`}
                      width={320}
                      height={220}
                      unoptimized
                    />
                  ))}
                </div>
              </section>
            )}

            <section
              aria-labelledby="property-heading"
              className="moderator-detail-card"
            >
              <div className="moderator-detail-card-heading">
                <h2 id="property-heading">Property</h2>
              </div>
              {property ? (
                <dl className="moderator-detail-facts">
                  <div>
                    <dt>Title</dt>
                    <dd>{property.title}</dd>
                  </div>
                  <div>
                    <dt>Type</dt>
                    <dd>{property.propertyType}</dd>
                  </div>
                  <div>
                    <dt>Address</dt>
                    <dd>{property.address}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>
                      {property.city}, {property.county}, {property.country}
                    </dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>{property.marketCategory ?? "Not specified"}</dd>
                  </div>
                  <div>
                    <dt>Property type key</dt>
                    <dd>{property.propertyTypeKey ?? "Not specified"}</dd>
                  </div>
                  <div>
                    <dt>Listing intent</dt>
                    <dd>{property.listingIntent ?? "Not specified"}</dd>
                  </div>
                  <div>
                    <dt>Intended audience</dt>
                    <dd>{property.intendedAudience ?? "Not specified"}</dd>
                  </div>
                </dl>
              ) : (
                <p>Property information is unavailable.</p>
              )}
            </section>

            <section
              aria-labelledby="pricing-heading"
              className="moderator-detail-card"
            >
              <div className="moderator-detail-card-heading">
                <h2 id="pricing-heading">Active pricing</h2>
              </div>
              {visibleDetail.pricing.length === 0 ? (
                <p className="mt-2">
                  No active structured prices were returned.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {visibleDetail.pricing.map((price) => (
                    <li key={price.id} className="moderator-pricing-item">
                      <p>
                        {formatAmount(price.amount, price.currency)} ·{" "}
                        {price.priceFrequency}
                      </p>
                      <p className="text-sm">
                        {price.listingIntent} · {price.subjectType} ·{" "}
                        {price.priceBasis}
                        {price.negotiable ? " · Negotiable" : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="publication-heading"
              className="moderator-detail-card moderator-validation-card"
            >
              <div className="moderator-detail-card-heading">
                <h2 id="publication-heading">Publication validation</h2>
              </div>
              <p>
                {visibleDetail.publication.ok
                  ? "This listing currently meets publication requirements."
                  : "This listing does not currently meet publication requirements."}
              </p>
              {issues.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {issues.map((issue) => (
                    <li key={`${issue.code}-${issue.message}`}>
                      <strong>{issue.code}:</strong> {issue.message}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="history-heading"
              className="moderator-detail-card moderator-history-card"
            >
              <div className="moderator-detail-card-heading">
                <h2 id="history-heading">Moderation history</h2>
                <Link
                  className="moderator-history-link"
                  href={`/admin/moderation/listings/${encodeURIComponent(listing.id)}/history`}
                >
                  All records
                </Link>
              </div>
              <ReviewList reviews={visibleDetail.history} />
            </section>

            {isPending(visibleDetail) ? (
              <section
                aria-labelledby="decision-heading"
                className="moderator-detail-card moderator-decision-card"
              >
                <div className="moderator-detail-card-heading">
                  <h2 id="decision-heading">Make a decision</h2>
                </div>
                {!visibleDetail.publication.ok && (
                  <p className="moderator-publication-caution">
                    Publication validation has issues. The backend validates
                    every approval and may reject it until these are resolved.
                  </p>
                )}
                <div className="moderator-decision-controls">
                  <button
                    type="button"
                    className="moderator-approve-button"
                    disabled={submitting}
                    onClick={() => void submitDecision("approve")}
                  >
                    {submitting ? "Submitting…" : "Approve listing"}
                  </button>
                  <label>
                    Rejection reason
                    <textarea
                      value={reason}
                      onChange={(event) =>
                        setReasonState({
                          key: requestKey,
                          value: event.target.value,
                        })
                      }
                      rows={3}
                      placeholder="Provide a clear reason for rejection"
                    />
                  </label>
                  <button
                    type="button"
                    className="moderator-reject-button"
                    disabled={submitting}
                    onClick={() => void submitDecision("reject")}
                  >
                    {submitting ? "Submitting…" : "Reject listing"}
                  </button>
                </div>
              </section>
            ) : (
              <p className="moderator-detail-card moderator-decision-complete">
                This listing is no longer pending review, so no new decision can
                be submitted.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ListingReviewPage() {
  return <ListingReviewPanel />;
}
