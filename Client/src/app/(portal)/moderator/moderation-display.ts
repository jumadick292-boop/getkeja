import type { ApiResult } from "@/lib/api/client";
import type { PublicationIssue } from "./moderation-types";

export function moderationError(
  result: Extract<ApiResult<unknown>, { ok: false }>,
): string {
  if (result.status === 401) {
    return "Your session has expired. Sign in again to continue.";
  }
  if (result.status === 403) {
    return "You do not have permission to perform this action.";
  }
  if (result.status === 404) {
    return "This listing could not be found. It may have been removed.";
  }
  if (result.status === 409) {
    return "This listing is no longer pending review. Reload the latest listing state.";
  }
  if (result.status === 422) {
    return (
      result.message || "The listing does not meet publication requirements."
    );
  }
  if (result.status >= 500) {
    return "The moderation service is unavailable. Try again shortly.";
  }
  return result.message || "The request could not be completed.";
}

export function publicationIssues(details: unknown): PublicationIssue[] {
  if (!Array.isArray(details)) return [];
  return details.filter(
    (issue): issue is PublicationIssue =>
      typeof issue === "object" &&
      issue !== null &&
      "code" in issue &&
      typeof issue.code === "string" &&
      "message" in issue &&
      typeof issue.message === "string",
  );
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export function formatAmount(
  amount: number | null | undefined,
  currency?: string | null,
): string {
  if (amount === null || amount === undefined) return "Not provided";
  const formatted = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currency ? `${currency} ` : ""}${formatted}`;
}
