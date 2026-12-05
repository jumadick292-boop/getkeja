"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

const PAGE_SIZE = 50;
const SAFE_METADATA_KEYS = [
  "action",
  "roleId",
  "permissionId",
  "permissionIds",
  "targetUserId",
  "scope",
  "organizationId",
  "resourceType",
  "resourceId",
  "isSystem",
] as const;

type AuditFilters = {
  actorId: string;
  sessionId: string;
  action: string;
  permissionId: string;
  decision: string;
  resourceType: string;
  resourceId: string;
  organizationId: string;
  fromDate: string;
  toDate: string;
};

type AuditEvent = {
  id: string;
  userId: string | null;
  sessionId?: string | null;
  organizationId?: string | null;
  decision: "allow" | "deny" | string;
  permissionId?: string | null;
  action?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
};

type AuditPageState = {
  key: string;
  events: AuditEvent[];
  hasNextPage: boolean;
  error: string;
};

const EMPTY_FILTERS: AuditFilters = {
  actorId: "",
  sessionId: "",
  action: "",
  permissionId: "",
  decision: "",
  resourceType: "",
  resourceId: "",
  organizationId: "",
  fromDate: "",
  toDate: "",
};

function formatApiError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString();
}

function safeMetadata(metadata: AuditEvent["metadata"]) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return [];
  }
  return SAFE_METADATA_KEYS.flatMap((key) => {
    const value = metadata[key];
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      return [[key, String(value)] as const];
    }
    if (
      Array.isArray(value) &&
      value.every((item) => typeof item === "string")
    ) {
      return [[key, value.join(", ")] as const];
    }
    return [];
  });
}

function localDateTimeToIso(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function isAuditEvent(value: unknown): value is AuditEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    (typeof record.userId === "string" || record.userId === null) &&
    typeof record.decision === "string" &&
    typeof record.createdAt === "string"
  );
}

function buildAuditQuery(filters: AuditFilters, offset: number) {
  const query = new URLSearchParams({
    limit: String(PAGE_SIZE + 1),
    offset: String(offset),
  });
  if (filters.actorId.trim()) query.set("userId", filters.actorId.trim());
  if (filters.sessionId.trim())
    query.set("sessionId", filters.sessionId.trim());
  if (filters.action.trim()) query.set("action", filters.action.trim());
  if (filters.permissionId.trim())
    query.set("permissionId", filters.permissionId.trim());
  if (filters.decision) query.set("decision", filters.decision);
  if (filters.resourceType.trim())
    query.set("resourceType", filters.resourceType.trim());
  if (filters.resourceId.trim())
    query.set("resourceId", filters.resourceId.trim());
  if (filters.organizationId.trim())
    query.set("organizationId", filters.organizationId.trim());
  const fromDate = localDateTimeToIso(filters.fromDate);
  const toDate = localDateTimeToIso(filters.toDate);
  if (fromDate) query.set("fromDate", fromDate);
  if (toDate) query.set("toDate", toDate);
  return query;
}

function AuditEventDetails({ event }: { event: AuditEvent }) {
  const metadata = safeMetadata(event.metadata);
  return (
    <section
      className="admin-audit-event-details"
      aria-label={`Details for ${event.action ?? "authorization event"}`}
    >
      <dl>
        <div>
          <dt>Event ID</dt>
          <dd>{event.id}</dd>
        </div>
        <div>
          <dt>Actor account ID</dt>
          <dd>{event.userId || "Unavailable"}</dd>
        </div>
        {event.sessionId && (
          <div>
            <dt>Session ID</dt>
            <dd>{event.sessionId}</dd>
          </div>
        )}
        <div>
          <dt>Permission</dt>
          <dd>{event.permissionId || "Unavailable"}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>
            {[event.resourceType, event.resourceId]
              .filter(Boolean)
              .join(" · ") || "Unavailable"}
          </dd>
        </div>
        {event.organizationId && (
          <div>
            <dt>Organization ID</dt>
            <dd>{event.organizationId}</dd>
          </div>
        )}
        <div>
          <dt>Timestamp</dt>
          <dd>{formatTimestamp(event.createdAt)}</dd>
        </div>
      </dl>
      <div className="admin-audit-metadata">
        <h4>Safe metadata fields</h4>
        {metadata.length ? (
          <dl>
            {metadata.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>
            No allowlisted metadata fields are available. Sensitive or
            unrecognized payload fields are not displayed.
          </p>
        )}
      </div>
    </section>
  );
}

export default function AdminAuditPage() {
  const { user } = useAuth();
  const hasAuditPermission =
    user?.permissions?.includes("admin.audit.view") ?? false;
  const [draftFilters, setDraftFilters] = useState<AuditFilters>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<AuditFilters>(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const query = useMemo(
    () => buildAuditQuery(filters, offset),
    [filters, offset],
  );
  const requestKey = `${query.toString()}|${retryCount}`;
  const [page, setPage] = useState<AuditPageState | null>(null);
  const loading = page?.key !== requestKey;
  const events = page?.key === requestKey ? page.events : [];
  const hasNextPage = page?.key === requestKey && page.hasNextPage;
  const error = page?.key === requestKey ? page.error : "";

  useEffect(() => {
    if (!hasAuditPermission) return;
    let active = true;
    const loadEvents = async () => {
      const result = await apiFetch<{ events: AuditEvent[] }>(
        `/auth/admin/audit?${query.toString()}`,
      );
      if (!active) return;
      if (
        result.ok &&
        Array.isArray(result.data?.events) &&
        result.data.events.every(isAuditEvent)
      ) {
        setPage({
          key: requestKey,
          events: result.data.events.slice(0, PAGE_SIZE),
          hasNextPage: result.data.events.length > PAGE_SIZE,
          error: "",
        });
      } else {
        setPage({
          key: requestKey,
          events: [],
          hasNextPage: false,
          error: result.ok
            ? "The Admin audit API returned an unexpected response."
            : formatApiError(result),
        });
      }
    };
    void loadEvents();
    return () => {
      active = false;
    };
  }, [hasAuditPermission, query, requestKey]);

  const updateDraft = (key: keyof AuditFilters, value: string) => {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  };

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFilters({ ...draftFilters });
    setOffset(0);
    setExpandedEventId(null);
    setRetryCount((count) => count + 1);
  };

  const resetFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setOffset(0);
    setExpandedEventId(null);
    setRetryCount((count) => count + 1);
  };

  const retry = () => setRetryCount((count) => count + 1);

  return (
    <>
      <WorkspaceHeading
        eyebrow="Governance"
        title="Audit & activity"
        description="Read-only authorization audit events recorded by the platform. This is not a complete history of every account or platform activity."
      />

      <div className="admin-audit-source-note" role="note">
        <strong>Source coverage</strong>
        <p>
          This workspace reads authorization audit events only. Account security
          events, moderation history, and other operational activity are
          separate audit sources and are not represented here.
        </p>
      </div>

      {!hasAuditPermission ? (
        <WorkspaceError message="Audit access requires admin.audit.view. The server independently enforces this permission." />
      ) : (
        <>
          <form
            className="workspace-panel admin-audit-filters"
            onSubmit={applyFilters}
          >
            <div className="workspace-panel-heading">
              <div>
                <h2>Filter authorization events</h2>
                <p>
                  Filters use the query parameters supported by the audit API.
                </p>
              </div>
            </div>
            <div className="admin-audit-filter-grid">
              <label>
                Actor user ID
                <input
                  value={draftFilters.actorId}
                  onChange={(event) =>
                    updateDraft("actorId", event.target.value)
                  }
                  placeholder="UUID"
                />
              </label>
              <label>
                Action
                <input
                  value={draftFilters.action}
                  maxLength={100}
                  onChange={(event) =>
                    updateDraft("action", event.target.value)
                  }
                  placeholder="Authorization or administrative action"
                />
              </label>
              <label>
                Session ID
                <input
                  value={draftFilters.sessionId}
                  onChange={(event) =>
                    updateDraft("sessionId", event.target.value)
                  }
                  placeholder="UUID"
                />
              </label>
              <label>
                Permission ID
                <input
                  value={draftFilters.permissionId}
                  maxLength={100}
                  onChange={(event) =>
                    updateDraft("permissionId", event.target.value)
                  }
                  placeholder="e.g. admin.users.view"
                />
              </label>
              <label>
                Outcome
                <select
                  value={draftFilters.decision}
                  onChange={(event) =>
                    updateDraft("decision", event.target.value)
                  }
                >
                  <option value="">All outcomes</option>
                  <option value="allow">Allowed</option>
                  <option value="deny">Denied</option>
                </select>
              </label>
              <label>
                Resource type
                <input
                  value={draftFilters.resourceType}
                  maxLength={50}
                  onChange={(event) =>
                    updateDraft("resourceType", event.target.value)
                  }
                />
              </label>
              <label>
                Target resource ID
                <input
                  value={draftFilters.resourceId}
                  onChange={(event) =>
                    updateDraft("resourceId", event.target.value)
                  }
                  placeholder="UUID"
                />
              </label>
              <label>
                Organization ID
                <input
                  value={draftFilters.organizationId}
                  onChange={(event) =>
                    updateDraft("organizationId", event.target.value)
                  }
                  placeholder="UUID"
                />
              </label>
              <label>
                From
                <input
                  type="datetime-local"
                  value={draftFilters.fromDate}
                  onChange={(event) =>
                    updateDraft("fromDate", event.target.value)
                  }
                />
              </label>
              <label>
                To
                <input
                  type="datetime-local"
                  value={draftFilters.toDate}
                  onChange={(event) =>
                    updateDraft("toDate", event.target.value)
                  }
                />
              </label>
            </div>
            <div className="workspace-panel-actions admin-audit-filter-actions">
              <button
                type="button"
                className="workspace-button workspace-button-secondary"
                onClick={resetFilters}
              >
                Clear filters
              </button>
              <button
                type="submit"
                className="workspace-button workspace-button-primary"
              >
                Apply filters
              </button>
            </div>
          </form>

          <section className="workspace-panel admin-audit-events">
            <div className="workspace-panel-heading">
              <div>
                <h2>Authorization events</h2>
                <p>Newest first, using the server’s audit ordering.</p>
              </div>
              <span className="workspace-count">
                {loading ? "Loading…" : `${events.length} events`}
              </span>
            </div>
            {error && (
              <>
                <WorkspaceError message={error} />
                <div className="admin-audit-retry">
                  <button
                    type="button"
                    className="workspace-button workspace-button-secondary"
                    onClick={retry}
                  >
                    Retry
                  </button>
                </div>
              </>
            )}
            {loading ? (
              <WorkspaceEmpty message="Loading authorization events…" />
            ) : error ? null : events.length === 0 ? (
              <WorkspaceEmpty message="No authorization events match these filters. Other audit categories are not queried by this workspace." />
            ) : (
              <>
                <div className="workspace-table-wrap">
                  <table className="workspace-table admin-audit-table">
                    <thead>
                      <tr>
                        <th>Actor</th>
                        <th>Action</th>
                        <th>Permission</th>
                        <th>Target</th>
                        <th>Outcome</th>
                        <th>Timestamp</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((event) => (
                        <Fragment key={event.id}>
                          <tr>
                            <td>
                              <strong>Account</strong>
                              <small>{event.userId || "Unavailable"}</small>
                            </td>
                            <td>{event.action || "Authorization event"}</td>
                            <td>{event.permissionId || "—"}</td>
                            <td>
                              {[event.resourceType, event.resourceId]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </td>
                            <td>
                              <span
                                className={`workspace-status status-${event.decision}`}
                              >
                                {event.decision}
                              </span>
                            </td>
                            <td>{formatTimestamp(event.createdAt)}</td>
                            <td>
                              <button
                                type="button"
                                className="workspace-inline-link workspace-link-button"
                                aria-expanded={expandedEventId === event.id}
                                aria-controls={`audit-detail-${event.id}`}
                                onClick={() =>
                                  setExpandedEventId((current) =>
                                    current === event.id ? null : event.id,
                                  )
                                }
                              >
                                {expandedEventId === event.id
                                  ? "Hide details"
                                  : "Details"}
                              </button>
                            </td>
                          </tr>
                          {expandedEventId === event.id && (
                            <tr
                              className="admin-audit-detail-row"
                              key={`${event.id}-details`}
                            >
                              <td colSpan={7}>
                                <div id={`audit-detail-${event.id}`}>
                                  <AuditEventDetails event={event} />
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="workspace-pagination">
                  <span>
                    Showing {offset + 1}–{offset + events.length}
                  </span>
                  <div>
                    <button
                      type="button"
                      className="workspace-button workspace-button-secondary"
                      disabled={loading || offset === 0}
                      onClick={() => {
                        setOffset((current) =>
                          Math.max(0, current - PAGE_SIZE),
                        );
                        setExpandedEventId(null);
                      }}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="workspace-button workspace-button-secondary"
                      disabled={loading || !hasNextPage}
                      onClick={() => {
                        setOffset((current) => current + PAGE_SIZE);
                        setExpandedEventId(null);
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
