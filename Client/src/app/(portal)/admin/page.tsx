"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Building2,
  CircleHelp,
  KeyRound,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  WorkspaceError,
  WorkspaceHeading,
  WorkspaceLink,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";
type AdminUser = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  accountStatus: string;
  createdAt: string;
};

type Role = { id: string; name: string };

type AuditEvent = {
  id: string;
  userId: string;
  permissionId?: string;
  decision?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  createdAt?: string;
  timestamp?: string;
};

type QueueItem = {
  listingId: string;
  title: string;
  propertyTitle: string;
  createdAt: string;
  status: string;
};

type QueueResponse = {
  items: QueueItem[];
  total: number;
  limit: number;
  offset: number;
};

type Snapshot<T> = {
  value: T | null;
  error: string;
};

type RentalOverview = {
  totalProperties: number;
  publishedListings: number;
  unavailableListings: number;
  vacantUnits: number;
  occupiedUnits: number;
  pendingApplications: number;
  activeTenancies: number;
};

type Metric = {
  label: string;
  value: string;
  description: string;
  icon: LucideIcon;
  tone: "green" | "amber" | "blue" | "red";
};

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function formatAge(value: string): string {
  const created = new Date(value).getTime();
  if (Number.isNaN(created)) return "—";
  const hours = Math.max(0, Math.floor((Date.now() - created) / 3_600_000));
  if (hours < 1) return "Less than 1h";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function eventLabel(event: AuditEvent): string {
  return event.action ?? event.permissionId ?? "Authorization event";
}

function formatApiError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAdminUser(value: unknown): value is AdminUser {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.email === "string" &&
    typeof value.accountStatus === "string" &&
    typeof value.createdAt === "string"
  );
}

function isQueueItem(value: unknown): value is QueueItem {
  return (
    isRecord(value) &&
    typeof value.listingId === "string" &&
    typeof value.title === "string" &&
    typeof value.propertyTitle === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.status === "string"
  );
}

function eventTime(event: AuditEvent): string {
  const value = event.createdAt ?? event.timestamp;
  if (!value) return "Time not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time not provided"
    : date.toLocaleString();
}

function MetricCard({ metric }: { metric: Metric }) {
  const Icon = metric.icon;
  return (
    <article className="admin-metric-card">
      <span className={`admin-metric-icon tone-${metric.tone}`}>
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="admin-metric-label">{metric.label}</span>
      <strong className="admin-metric-value">{metric.value}</strong>
      <span className="admin-metric-description">{metric.description}</span>
    </article>
  );
}

function UnavailableRow({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <li className="admin-queue-row">
      <span className="admin-queue-icon">
        <Icon size={15} aria-hidden="true" />
      </span>
      <span>{label}</span>
      <span className="admin-unavailable-count">Unavailable</span>
    </li>
  );
}

export default function AdminOverviewPage() {
  const { user } = useAuth();
  const permissions = user?.permissions ?? [];
  const canViewUsers = permissions.includes("admin.users.view");
  const canManageRoles = permissions.includes("admin.roles.manage");
  const canViewAudit =
    permissions.includes("admin.audit.view") && canManageRoles;
  const canModerateListings = permissions.includes("property.moderate");
  const canViewRentalOperations = permissions.includes(
    "rental.operations.view",
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [accounts, setAccounts] = useState<Snapshot<AdminUser[]>>({
    value: null,
    error: "",
  });
  const [roles, setRoles] = useState<Snapshot<{ roles: Role[] }>>({
    value: null,
    error: "",
  });
  const [audit, setAudit] = useState<Snapshot<{ events: AuditEvent[] }>>({
    value: null,
    error: "",
  });
  const [queue, setQueue] = useState<Snapshot<QueueResponse>>({
    value: null,
    error: "",
  });
  const [rentalOverview, setRentalOverview] = useState<
    Snapshot<RentalOverview>
  >({
    value: null,
    error: "",
  });

  useEffect(() => {
    if (!canViewUsers) return;
    let active = true;
    void apiFetch<AdminUser[]>("/auth/admin/users?limit=5&offset=0").then(
      (result) => {
        if (!active) return;
        if (
          result.ok &&
          Array.isArray(result.data) &&
          result.data.every(isAdminUser)
        ) {
          setAccounts({ value: result.data, error: "" });
        } else {
          setAccounts({
            value: null,
            error: result.ok
              ? "The Admin users API returned an unexpected response."
              : formatApiError(result),
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [canViewUsers, refreshKey]);

  useEffect(() => {
    if (!canManageRoles) return;
    let active = true;
    void apiFetch<{ roles: Role[] }>("/auth/admin/roles").then((result) => {
      if (!active) return;
      if (result.ok && Array.isArray(result.data?.roles)) {
        setRoles({ value: result.data, error: "" });
      } else {
        setRoles({
          value: null,
          error: result.ok
            ? "The Admin roles API returned an unexpected response."
            : formatApiError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [canManageRoles, refreshKey]);

  useEffect(() => {
    if (!canViewAudit) return;
    let active = true;
    void apiFetch<{ events: AuditEvent[] }>(
      "/auth/admin/audit?limit=5&offset=0",
    ).then((result) => {
      if (!active) return;
      if (result.ok && Array.isArray(result.data?.events)) {
        setAudit({ value: result.data, error: "" });
      } else {
        setAudit({
          value: null,
          error: result.ok
            ? "The Admin audit API returned an unexpected response."
            : formatApiError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [canViewAudit, refreshKey]);

  useEffect(() => {
    if (!canModerateListings) return;
    let active = true;
    void apiFetch<QueueResponse>(
      "/landlord/moderation/queue?status=pending_review&limit=10&offset=0",
    ).then((result) => {
      if (!active) return;
      if (
        result.ok &&
        Array.isArray(result.data?.items) &&
        result.data.items.every(isQueueItem) &&
        typeof result.data.total === "number"
      ) {
        setQueue({ value: result.data, error: "" });
      } else {
        setQueue({
          value: null,
          error: result.ok
            ? "The moderation queue API returned an unexpected response."
            : formatApiError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [canModerateListings, refreshKey]);

  useEffect(() => {
    if (!canViewRentalOperations) return;
    let active = true;
    void apiFetch<RentalOverview>("/rental-admin/overview").then((result) => {
      if (!active) return;
      if (
        result.ok &&
        typeof result.data?.totalProperties === "number" &&
        typeof result.data.publishedListings === "number" &&
        typeof result.data.vacantUnits === "number" &&
        typeof result.data.occupiedUnits === "number" &&
        typeof result.data.pendingApplications === "number" &&
        typeof result.data.activeTenancies === "number"
      ) {
        setRentalOverview({ value: result.data, error: "" });
      } else {
        setRentalOverview({
          value: null,
          error: result.ok
            ? "The rental operations overview returned an unexpected response."
            : formatApiError(result),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [canViewRentalOperations, refreshKey]);

  const metrics: Metric[] = [
    {
      label: "Active users",
      value: "Unavailable",
      description:
        "The Admin API does not expose an aggregate active-user count.",
      icon: Users,
      tone: "green",
    },
    {
      label: "Pending verifications",
      value: "Unavailable",
      description:
        "The Admin API does not expose an aggregate verification count.",
      icon: ShieldCheck,
      tone: "amber",
    },
    {
      label: "Listings to review",
      value: canModerateListings
        ? queue.value
          ? String(queue.value.total)
          : queue.error
            ? "Unavailable"
            : "Loading…"
        : "Unavailable",
      description: canModerateListings
        ? "Pending review count from the authorized moderation queue."
        : "This session has no listing-moderation permission.",
      icon: Building2,
      tone: "blue",
    },
    {
      label: "Vacant units",
      value: canViewRentalOperations
        ? rentalOverview.value
          ? String(rentalOverview.value.vacantUnits)
          : rentalOverview.error
            ? "Unavailable"
            : "Loading…"
        : "Unavailable",
      description:
        "Current vacant-unit count from the rental operations overview.",
      icon: Building2,
      tone: "green",
    },
    {
      label: "Open support issues",
      value: "Unavailable",
      description:
        "No support-issue count is exposed by the current Admin API.",
      icon: CircleHelp,
      tone: "red",
    },
  ];

  const apiErrors = [
    accounts.error,
    roles.error,
    audit.error,
    queue.error,
    rentalOverview.error,
  ].filter(Boolean);

  const retryDashboard = () => {
    setAccounts((current) =>
      canViewUsers ? { value: null, error: "" } : current,
    );
    setRoles((current) =>
      canManageRoles ? { value: null, error: "" } : current,
    );
    setAudit((current) =>
      canViewAudit ? { value: null, error: "" } : current,
    );
    setQueue((current) =>
      canModerateListings ? { value: null, error: "" } : current,
    );
    setRentalOverview((current) =>
      canViewRentalOperations ? { value: null, error: "" } : current,
    );
    setRefreshKey((key) => key + 1);
  };

  return (
    <div className="admin-dashboard">
      <WorkspaceHeading
        eyebrow="Platform overview"
        title="Dashboard"
        description="A current overview of the administration and moderation data available to your permissions."
      />

      <section className="admin-metric-grid" aria-label="Platform metrics">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} metric={metric} />
        ))}
      </section>

      {apiErrors.map((error) => (
        <WorkspaceError key={error} message={error} />
      ))}
      {apiErrors.length > 0 && (
        <button
          type="button"
          className="workspace-button workspace-button-secondary"
          onClick={retryDashboard}
        >
          Retry dashboard data
        </button>
      )}

      <div className="admin-dashboard-grid">
        <section className="workspace-panel admin-dashboard-panel">
          <div className="workspace-panel-heading">
            <div>
              <h2>Platform growth</h2>
              <p>Growth analytics are not available from the current API.</p>
            </div>
            <BarChart3 size={18} aria-hidden="true" />
          </div>
          <div className="admin-unavailable-panel" role="status">
            <BarChart3 size={24} aria-hidden="true" />
            <strong>Analytics unavailable</strong>
            <p>
              No user or listing time-series endpoint is available. Chart values
              are not estimated or generated.
            </p>
          </div>
        </section>

        <section className="workspace-panel admin-dashboard-panel">
          <div className="workspace-panel-heading">
            <div>
              <h2>Moderation queue</h2>
              <p>
                Only queues available to your current permissions are shown.
              </p>
            </div>
          </div>
          <ul className="admin-queue-summary">
            {canModerateListings ? (
              <li className="admin-queue-row">
                <span className="admin-queue-icon">
                  <Building2 size={15} aria-hidden="true" />
                </span>
                <span>Listings pending review</span>
                <strong>
                  {queue.value
                    ? queue.value.total
                    : queue.error
                      ? "Unavailable"
                      : "Loading…"}
                </strong>
              </li>
            ) : (
              <UnavailableRow
                icon={Building2}
                label="Listings pending review"
              />
            )}
            <UnavailableRow icon={ShieldCheck} label="Provider verifications" />
            <UnavailableRow icon={AlertCircle} label="Reported issues" />
            <UnavailableRow icon={Users} label="Users flagged" />
          </ul>
        </section>
      </div>

      <section className="workspace-panel admin-dashboard-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Needs review</h2>
            <p>
              Items are displayed only when an authorized review endpoint
              returns them.
            </p>
          </div>
        </div>
        <div className="workspace-table-wrap">
          <table className="workspace-table admin-review-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Type</th>
                <th>Submitted by</th>
                <th>Age</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            {canModerateListings && queue.value?.items.length ? (
              <tbody>
                {queue.value.items.map((item) => {
                  return (
                    <tr key={item.listingId}>
                      <td>
                        <strong>{item.title}</strong>
                        <small>{item.propertyTitle}</small>
                      </td>
                      <td>Listing</td>
                      <td>Not provided by queue API</td>
                      <td>{formatAge(item.createdAt)}</td>
                      <td>
                        <span className="workspace-status">
                          {item.status.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>
                        <span className="admin-unavailable-count">
                          Review in the separate Moderator workspace
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ) : (
              <tbody>
                <tr>
                  <td colSpan={6}>
                    <p className="workspace-empty">
                      {queue.error
                        ? "The authorized listing queue could not be loaded."
                        : canModerateListings
                          ? queue.value
                            ? "No listings are currently awaiting review."
                            : "Loading the authorized review queue…"
                          : "No needs-review endpoint is available to this Admin session."}
                    </p>
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>
      </section>

      <div className="admin-dashboard-grid">
        {canViewUsers && (
          <section className="workspace-panel admin-dashboard-panel">
            <div className="workspace-panel-heading">
              <div>
                <h2>Recent accounts</h2>
                <p>Latest records returned by the existing Admin API.</p>
              </div>
              <WorkspaceLink href="/admin/users">View directory</WorkspaceLink>
            </div>
            {accounts.value === null ? (
              <p className="workspace-empty" role="status">
                {accounts.error
                  ? "Account records could not be loaded."
                  : "Loading account records…"}
              </p>
            ) : accounts.value.length === 0 ? (
              <p className="workspace-empty">No accounts were returned.</p>
            ) : (
              <div className="workspace-table-wrap">
                <table className="workspace-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.value.map((account) => (
                      <tr key={account.id}>
                        <td>
                          <strong>
                            {[account.firstName, account.lastName]
                              .filter(Boolean)
                              .join(" ") || account.email}
                          </strong>
                          <small>{account.email}</small>
                        </td>
                        <td>
                          <span
                            className={`workspace-status status-${account.accountStatus}`}
                          >
                            {account.accountStatus.replaceAll("_", " ")}
                          </span>
                        </td>
                        <td>{formatDate(account.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {canManageRoles && (
          <section className="workspace-panel admin-dashboard-panel">
            <div className="workspace-panel-heading">
              <div>
                <h2>Access overview</h2>
                <p>Role configuration returned by the authorization API.</p>
              </div>
              <WorkspaceLink href="/admin/access">Review access</WorkspaceLink>
            </div>
            {roles.value ? (
              <div className="admin-access-overview">
                <div className="admin-access-summary">
                  <span className="admin-access-icon">
                    <KeyRound size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <strong>{roles.value.roles.length} configured roles</strong>
                    <span>
                      {user?.roles.join(", ") || "Administrator"} on this
                      session
                    </span>
                  </div>
                </div>
                <p className="admin-access-note">
                  Permissions remain subject to server-side authorization. This
                  overview does not grant or change access.
                </p>
              </div>
            ) : (
              <p className="workspace-empty" role="status">
                {roles.error
                  ? "Role data could not be loaded."
                  : "Loading role data…"}
              </p>
            )}
          </section>
        )}
      </div>

      {canViewAudit && (
        <section className="workspace-panel admin-dashboard-panel">
          <div className="workspace-panel-heading">
            <div>
              <h2>Recent authorization activity</h2>
              <p>Latest events returned by the authorization audit API.</p>
            </div>
            <WorkspaceLink href="/admin/audit">View audit log</WorkspaceLink>
          </div>
          {audit.value === null ? (
            <p className="workspace-empty" role="status">
              {audit.error
                ? "Audit events could not be loaded."
                : "Loading audit events…"}
            </p>
          ) : audit.value.events.length === 0 ? (
            <p className="workspace-empty">No audit events were returned.</p>
          ) : (
            <ol className="admin-activity-list">
              {audit.value.events.map((event) => (
                <li key={event.id}>
                  <span className="admin-activity-marker" aria-hidden="true" />
                  <div className="admin-activity-copy">
                    <strong>{eventLabel(event)}</strong>
                    <span>
                      {event.userId}
                      {event.decision ? ` · ${event.decision}` : ""}
                      {event.resourceType ? ` · ${event.resourceType}` : ""}
                    </span>
                  </div>
                  <time>{eventTime(event)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
