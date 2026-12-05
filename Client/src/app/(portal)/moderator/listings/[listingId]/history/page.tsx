"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
import { formatDate, moderationError } from "../../../moderation-display";
import type { ModerationReview } from "../../../moderation-types";

export default function ListingHistoryPage() {
  const params = useParams<{ listingId: string }>();
  const listingId = Array.isArray(params.listingId)
    ? params.listingId[0]
    : params.listingId;
  const { accessToken } = useAuth();
  const [historyState, setHistoryState] = useState<
    | { key: string; kind: "loading" }
    | { key: string; kind: "loaded"; reviews: ModerationReview[] }
    | { key: string; kind: "error"; message: string }
  >({ key: "", kind: "loading" });
  const requestKey = `${accessToken ?? ""}:${listingId}`;

  useEffect(() => {
    let active = true;
    void apiFetch<ModerationReview[]>(
      `/landlord/listings/${encodeURIComponent(listingId)}/moderation`,
      {},
      accessToken ?? undefined,
    ).then((result) => {
      if (!active) return;
      if (result.ok) {
        setHistoryState({
          key: requestKey,
          kind: "loaded",
          reviews: result.data,
        });
      } else {
        setHistoryState({
          key: requestKey,
          kind: "error",
          message: moderationError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [accessToken, listingId, requestKey]);

  const currentState =
    historyState.key === requestKey
      ? historyState
      : { key: requestKey, kind: "loading" as const };
  const loading = currentState.kind === "loading";
  const error = currentState.kind === "error" ? currentState.message : null;
  const reviews = currentState.kind === "loaded" ? currentState.reviews : [];

  return (
    <section className="space-y-5">
      <header>
        <Link
          className="text-sm underline"
          href={`/admin/moderation/listings/${encodeURIComponent(listingId)}`}
        >
          Back to listing review
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Moderation history</h1>
        <p className="text-sm text-muted-foreground">Listing ID: {listingId}</p>
      </header>

      {loading && <p role="status">Loading moderation history…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && reviews.length === 0 && (
        <p className="rounded border p-4">
          No moderation decisions have been recorded.
        </p>
      )}
      {!loading && !error && reviews.length > 0 && (
        <ol aria-label="Read-only moderation records" className="space-y-3">
          {reviews.map((review) => (
            <li key={review.id} className="rounded border p-4">
              <h2 className="font-medium capitalize">{review.decision}</h2>
              <dl className="mt-2 space-y-1 text-sm">
                <div>
                  <dt className="inline font-medium">Review ID: </dt>
                  <dd className="inline">{review.id}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Listing ID: </dt>
                  <dd className="inline">{review.listingId}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Reviewer ID: </dt>
                  <dd className="inline">{review.reviewerId}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Recorded: </dt>
                  <dd className="inline">{formatDate(review.createdAt)}</dd>
                </div>
                {review.reason && (
                  <div>
                    <dt className="inline font-medium">Reason: </dt>
                    <dd className="inline">{review.reason}</dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
