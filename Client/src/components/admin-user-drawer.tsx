"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

type UserDetail = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  accountStatus: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  mfaEnabled: boolean;
  roles: string[];
  loginMethods: { provider: string; verified: boolean }[];
  createdAt: string;
  updatedAt: string;
};

type RoleSummary = {
  id: string;
  name: string;
  description?: string | null;
  isPubliclyAssignable: boolean;
};

type RolePermission = {
  id: string;
  name: string;
  category: string;
};

type RoleDetail = {
  role: RoleSummary;
  permissions: RolePermission[];
};

type AuditEvent = {
  id: string;
  userId?: string;
  permissionId?: string;
  decision?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  createdAt?: string;
};

const actionsByStatus: Record<string, string[]> = {
  active: ["suspend", "lock", "deactivate"],
  pending_verification: ["suspend", "lock", "deactivate"],
  suspended: ["reinstate"],
  locked: ["unlock"],
  deactivated: ["reactivate"],
};

type Props = {
  userId: string;
  onClose: () => void;
  onUpdated: () => void;
};

function formatApiError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUserDetail(value: unknown): value is UserDetail {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.email === "string" &&
    typeof value.accountStatus === "string" &&
    typeof value.emailVerified === "boolean" &&
    typeof value.phoneVerified === "boolean" &&
    typeof value.mfaEnabled === "boolean" &&
    Array.isArray(value.roles) &&
    value.roles.every((role) => typeof role === "string") &&
    Array.isArray(value.loginMethods) &&
    value.loginMethods.every(
      (method) =>
        isRecord(method) &&
        typeof method.provider === "string" &&
        typeof method.verified === "boolean",
    ) &&
    (value.firstName === undefined ||
      value.firstName === null ||
      typeof value.firstName === "string") &&
    (value.lastName === undefined ||
      value.lastName === null ||
      typeof value.lastName === "string") &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

function isRoleSummary(value: unknown): value is RoleSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.description === undefined ||
      value.description === null ||
      typeof value.description === "string") &&
    typeof value.isPubliclyAssignable === "boolean"
  );
}

function isRolePermission(value: unknown): value is RolePermission {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.category === "string"
  );
}

function isAuditEvent(value: unknown): value is AuditEvent {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.createdAt === "string" &&
    [
      "userId",
      "permissionId",
      "decision",
      "action",
      "resourceType",
      "resourceId",
    ].every((key) => value[key] === undefined || typeof value[key] === "string")
  );
}

export function AdminUserDrawer({ userId, onClose, onUpdated }: Props) {
  const { user } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const savingRef = useRef(false);
  const [detailState, setDetailState] = useState<{
    id: string;
    user: UserDetail;
  } | null>(null);
  const [detailErrorState, setDetailErrorState] = useState<{
    id: string;
    message: string;
  } | null>(null);
  const [detailRetry, setDetailRetry] = useState(0);
  const [activeTab, setActiveTab] = useState<"profile" | "roles" | "activity">(
    "profile",
  );
  const [roleState, setRoleState] = useState<{
    requestKey: string;
    error: string;
    roles: RoleDetail[];
  }>({ requestKey: "", error: "", roles: [] });
  const [roleRetry, setRoleRetry] = useState(0);
  const [activityState, setActivityState] = useState<{
    requestKey: string;
    error: string;
    events: AuditEvent[];
  }>({ requestKey: "", error: "", events: [] });
  const [activityRetry, setActivityRetry] = useState(0);
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const detail = detailState?.id === userId ? detailState.user : null;
  const detailError =
    detailErrorState?.id === userId ? detailErrorState.message : "";
  const roleRequestKey = `${userId}:${roleRetry}`;
  const activityRequestKey = `${userId}:${activityRetry}`;
  const roleStateIsCurrent = roleState.requestKey === roleRequestKey;
  const activityStateIsCurrent =
    activityState.requestKey === activityRequestKey;
  const roleLoading = !roleStateIsCurrent;
  const roleError = roleStateIsCurrent ? roleState.error : "";
  const loadedRoles = roleStateIsCurrent ? roleState.roles : [];
  const activityLoading = !activityStateIsCurrent;
  const activityError = activityStateIsCurrent ? activityState.error : "";
  const loadedActivity = activityStateIsCurrent ? activityState.events : [];
  const permissions = user?.permissions ?? [];
  const canViewSensitiveFields = permissions.includes("admin.users.view");
  const canManageStatus = permissions.includes("admin.users.suspend");
  const canViewRoles = permissions.includes("admin.roles.manage");
  const canViewActivity =
    canViewRoles && permissions.includes("admin.audit.view");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadUser = async () => {
      const result = await apiFetch<UserDetail>(
        `/auth/admin/users/${encodeURIComponent(userId)}`,
      );
      if (!active) return;
      if (result.ok && isUserDetail(result.data)) {
        setDetailState({ id: userId, user: result.data });
        setDetailErrorState((current) =>
          current?.id === userId ? null : current,
        );
      } else {
        setDetailErrorState({
          id: userId,
          message: result.ok
            ? "The Admin user API returned an unexpected response."
            : formatApiError(result),
        });
      }
    };
    void loadUser();
    return () => {
      active = false;
    };
  }, [detailRetry, userId]);

  useEffect(() => {
    if (activeTab !== "roles" || !detail || !canViewRoles) return;
    if (roleState.requestKey === roleRequestKey) return;
    let active = true;

    const loadRoles = async () => {
      const roleResult = await apiFetch<{ roles: RoleSummary[] }>(
        "/auth/admin/roles",
      );
      if (!roleResult.ok) {
        if (active) {
          setRoleState({
            requestKey: roleRequestKey,
            error: formatApiError(roleResult),
            roles: [],
          });
        }
        return;
      }
      if (
        !Array.isArray(roleResult.data?.roles) ||
        !roleResult.data.roles.every(isRoleSummary)
      ) {
        if (active) {
          setRoleState({
            requestKey: roleRequestKey,
            error: "The Admin roles API returned an unexpected response.",
            roles: [],
          });
        }
        return;
      }

      const roleDetails = await Promise.all(
        detail.roles.map(async (roleId) => {
          const role = roleResult.data.roles.find(
            (candidate) => candidate.id === roleId,
          );
          if (!role) return { ok: false as const, roleId };
          const permissionResult = await apiFetch<{
            permissions: RolePermission[];
          }>(`/auth/admin/roles/${encodeURIComponent(roleId)}/permissions`);
          if (!permissionResult.ok) {
            return { ok: false as const, roleId, error: permissionResult };
          }
          if (
            !Array.isArray(permissionResult.data?.permissions) ||
            !permissionResult.data.permissions.every(isRolePermission)
          ) {
            return {
              ok: false as const,
              roleId,
              error: {
                status: 0,
                message:
                  "The role permissions API returned an unexpected response.",
              },
            };
          }
          return {
            ok: true as const,
            value: { role, permissions: permissionResult.data.permissions },
          };
        }),
      );
      if (!active) return;
      const failedRole = roleDetails.find((result) => !result.ok);
      if (failedRole) {
        setRoleState({
          requestKey: roleRequestKey,
          error:
            "Role details could not be fully loaded. Assigned role IDs are shown without inferred classifications.",
          roles: [],
        });
        return;
      }
      setRoleState({
        requestKey: roleRequestKey,
        error: "",
        roles: roleDetails.flatMap((result) =>
          result.ok ? [result.value] : [],
        ),
      });
    };
    void loadRoles();
    return () => {
      active = false;
    };
  }, [activeTab, canViewRoles, detail, roleRequestKey, roleState.requestKey]);

  useEffect(() => {
    if (activeTab !== "activity" || !detail || !canViewActivity) return;
    if (activityState.requestKey === activityRequestKey) return;
    let active = true;
    const query = new URLSearchParams({
      userId,
      limit: "50",
      offset: "0",
    });

    const loadActivity = async () => {
      const result = await apiFetch<{ events: AuditEvent[] }>(
        `/auth/admin/audit?${query}`,
      );
      if (!active) return;
      if (
        result.ok &&
        Array.isArray(result.data?.events) &&
        result.data.events.every(isAuditEvent)
      ) {
        setActivityState({
          requestKey: activityRequestKey,
          error: "",
          events: result.data.events,
        });
      } else {
        setActivityState({
          requestKey: activityRequestKey,
          error: result.ok
            ? "The Admin audit API returned an unexpected response."
            : formatApiError(result),
          events: [],
        });
      }
    };
    void loadActivity();
    return () => {
      active = false;
    };
  }, [
    activeTab,
    activityRequestKey,
    activityState.requestKey,
    canViewActivity,
    detail,
    userId,
  ]);

  const submitStatusAction = async (statusAction: string) => {
    if (
      !detail ||
      detail.id === user?.id ||
      !canManageStatus ||
      reason.trim().length < 3 ||
      savingRef.current
    ) {
      return;
    }
    if (!window.confirm(`Confirm ${statusAction} for ${detail.email}?`)) return;
    savingRef.current = true;
    setSaving(true);
    setAction(statusAction);
    setDetailErrorState(null);
    setNotice("");
    const result = await apiFetch<{ accountStatus: string }>(
      `/auth/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ action: statusAction, reason: reason.trim() }),
      },
    );
    if (!result.ok) {
      setDetailErrorState({ id: userId, message: formatApiError(result) });
      savingRef.current = false;
      setSaving(false);
      return;
    }

    onUpdated();
    const refreshed = await apiFetch<UserDetail>(
      `/auth/admin/users/${encodeURIComponent(userId)}`,
    );
    if (!refreshed.ok) {
      setDetailErrorState({
        id: userId,
        message: `Status change succeeded, but the record could not be refreshed: ${formatApiError(refreshed)}`,
      });
      setDetailState({
        id: userId,
        user:
          typeof result.data?.accountStatus === "string"
            ? { ...detail, accountStatus: result.data.accountStatus }
            : detail,
      });
    } else {
      setDetailState({ id: userId, user: refreshed.data });
    }
    setReason("");
    setNotice("Account status update confirmed by the server.");
    savingRef.current = false;
    setSaving(false);
  };

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };
  const selectTab = (tab: "profile" | "roles" | "activity") =>
    setActiveTab(tab);
  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = ["profile", "roles", "activity"] as const;
    const currentIndex = tabs.indexOf(activeTab);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight")
      nextIndex = (currentIndex + 1) % tabs.length;
    if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = tabs.length - 1;
    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = tabs[nextIndex];
      selectTab(nextTab);
      document.getElementById(`user-${nextTab}-tab`)?.focus();
    }
  };
  const title =
    [detail?.firstName, detail?.lastName].filter(Boolean).join(" ") ||
    detail?.email ||
    "User record";
  const initials = title
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  const publicRoles = loadedRoles.filter(
    ({ role }) => role.isPubliclyAssignable,
  );
  const restrictedRoles = loadedRoles.filter(
    ({ role }) => !role.isPubliclyAssignable,
  );
  const platformPermissions = loadedRoles.flatMap(({ role, permissions }) =>
    permissions
      .filter(({ id }) => id.startsWith("admin."))
      .map((permission) => ({ ...permission, roleName: role.name })),
  );
  const otherPermissions = loadedRoles.flatMap(({ role, permissions }) =>
    permissions
      .filter(({ id }) => !id.startsWith("admin."))
      .map((permission) => ({ ...permission, roleName: role.name })),
  );
  const availableActions =
    detail && detail.id !== user?.id
      ? (actionsByStatus[detail.accountStatus] ?? [])
      : [];

  return (
    <dialog
      ref={dialogRef}
      className="user-drawer-dialog"
      aria-labelledby="user-drawer-title"
      onClick={(event) => {
        if (event.target === dialogRef.current) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <aside className="user-drawer">
        <header className="user-drawer-header">
          <div>
            <p className="workspace-eyebrow">Administrator</p>
            <h2 id="user-drawer-title">User record</h2>
          </div>
          <button
            type="button"
            className="user-drawer-close"
            aria-label="Close user record"
            onClick={close}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        {detail ? (
          <>
            <section className="user-drawer-identity">
              <span className="user-drawer-avatar" aria-hidden="true">
                {initials}
              </span>
              <div className="user-drawer-identity-copy">
                <h3>{title}</h3>
                <p>{detail.email}</p>
                <p>Joined {formatDate(detail.createdAt)}</p>
                <p>Account type is not returned by the Admin API.</p>
              </div>
              <span
                className={`workspace-status status-${detail.accountStatus}`}
              >
                {detail.accountStatus.replaceAll("_", " ")}
              </span>
            </section>

            <div
              className="user-drawer-tabs"
              role="tablist"
              aria-label="User record sections"
              onKeyDown={handleTabKeyDown}
            >
              {(["profile", "roles", "activity"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  aria-controls={`user-${tab}-panel`}
                  id={`user-${tab}-tab`}
                  tabIndex={activeTab === tab ? 0 : -1}
                  onClick={() => selectTab(tab)}
                >
                  {tab[0].toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>

            {activeTab === "profile" ? (
              <section
                className="user-drawer-tab-panel"
                id="user-profile-panel"
                role="tabpanel"
                aria-labelledby="user-profile-tab"
                tabIndex={0}
              >
                {notice && (
                  <p className="workspace-success" role="status">
                    {notice}
                  </p>
                )}
                <div className="user-drawer-status-notice">
                  <strong>Account status history</strong>
                  <p>
                    Only the current status is returned by the account API.
                    Status-change history and reasons are unavailable here.
                  </p>
                </div>
                <dl className="user-drawer-fields">
                  <div>
                    <dt>Email</dt>
                    <dd>{detail.email}</dd>
                  </div>
                  <div>
                    <dt>Email verification</dt>
                    <dd>
                      {detail.emailVerified ? "Verified" : "Not verified"}
                    </dd>
                  </div>
                  <div>
                    <dt>Phone verification</dt>
                    <dd>
                      {detail.phoneVerified ? "Verified" : "Not verified"}
                    </dd>
                  </div>
                  {canViewSensitiveFields && (
                    <>
                      <div>
                        <dt>Multi-factor authentication</dt>
                        <dd>{detail.mfaEnabled ? "Enabled" : "Not enabled"}</dd>
                      </div>
                      <div>
                        <dt>Account ID</dt>
                        <dd>{detail.id}</dd>
                      </div>
                      <div>
                        <dt>Last updated</dt>
                        <dd>{formatDate(detail.updatedAt)}</dd>
                      </div>
                    </>
                  )}
                  <div>
                    <dt>Registered</dt>
                    <dd>{formatDate(detail.createdAt)}</dd>
                  </div>
                </dl>
                {canViewSensitiveFields && detail.loginMethods.length > 0 && (
                  <section className="user-drawer-subsection">
                    <h3>Sign-in methods</h3>
                    {detail.loginMethods.map((method) => (
                      <p key={`${method.provider}-${method.verified}`}>
                        {method.provider}:{" "}
                        {method.verified ? "verified" : "unverified"}
                      </p>
                    ))}
                  </section>
                )}
                <p className="user-drawer-limitation">
                  Sensitive profile fields are shown only to administrators with{" "}
                  <code>admin.users.view</code>. Identity documents, passwords,
                  tokens, phone numbers, and authentication secrets are not
                  returned or displayed.
                </p>
              </section>
            ) : activeTab === "roles" ? (
              <section
                className="user-drawer-tab-panel"
                id="user-roles-panel"
                role="tabpanel"
                aria-labelledby="user-roles-tab"
                tabIndex={0}
              >
                {!canViewRoles ? (
                  <p className="user-drawer-limitation" role="status">
                    Role classification is unavailable without{" "}
                    <code>admin.roles.manage</code>. The user detail API returns
                    role IDs only.
                  </p>
                ) : roleLoading ? (
                  <p className="user-drawer-loading" role="status">
                    Loading role details…
                  </p>
                ) : roleError ? (
                  <>
                    <p className="workspace-error" role="alert">
                      {roleError}
                    </p>
                    <ul className="user-drawer-role-list">
                      {detail.roles.map((role) => (
                        <li key={role}>{role}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      className="workspace-button workspace-button-secondary"
                      onClick={() => setRoleRetry((retry) => retry + 1)}
                    >
                      Retry role details
                    </button>
                  </>
                ) : (
                  <>
                    <section className="user-drawer-subsection">
                      <h3>Publicly assignable account roles</h3>
                      {publicRoles.length ? (
                        <ul className="user-drawer-role-list">
                          {publicRoles.map(({ role }) => (
                            <li key={role.id}>
                              <strong>{role.name}</strong>
                              {role.description && <p>{role.description}</p>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>No publicly assignable roles are assigned.</p>
                      )}
                    </section>
                    <section className="user-drawer-subsection">
                      <h3>Other assigned roles</h3>
                      {restrictedRoles.length ? (
                        restrictedRoles.map(({ role }) => (
                          <div
                            className="user-drawer-platform-role"
                            key={role.id}
                          >
                            <strong>{role.name}</strong>
                            {role.description && <p>{role.description}</p>}
                          </div>
                        ))
                      ) : (
                        <p>No non-publicly assignable roles are assigned.</p>
                      )}
                    </section>
                    <section className="user-drawer-subsection">
                      <h3>Privileged platform permissions</h3>
                      {platformPermissions.length ? (
                        <ul className="user-drawer-permission-list">
                          {platformPermissions.map((grant) => (
                            <li key={`${grant.roleName}-${grant.id}`}>
                              <code>{grant.id}</code>
                              <span>
                                {grant.roleName} · {grant.category}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>
                          No <code>admin.*</code> permissions are assigned.
                        </p>
                      )}
                    </section>
                    <section className="user-drawer-subsection">
                      <h3>Other role permissions</h3>
                      {otherPermissions.length ? (
                        <ul className="user-drawer-permission-list">
                          {otherPermissions.map((grant) => (
                            <li key={`${grant.roleName}-${grant.id}`}>
                              <code>{grant.id}</code>
                              <span>
                                {grant.roleName} · {grant.category}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>No other role permissions are assigned.</p>
                      )}
                    </section>
                    <p className="user-drawer-limitation">
                      Role assignments and permissions are read-only here.
                      Changing account roles is not part of this workflow.
                    </p>
                  </>
                )}
              </section>
            ) : (
              <section
                className="user-drawer-tab-panel"
                id="user-activity-panel"
                role="tabpanel"
                aria-labelledby="user-activity-tab"
                tabIndex={0}
              >
                {!canViewActivity ? (
                  <p className="user-drawer-limitation" role="status">
                    Authorization activity requires both{" "}
                    <code>admin.roles.manage</code> and{" "}
                    <code>admin.audit.view</code>.
                  </p>
                ) : activityLoading ? (
                  <p className="user-drawer-loading" role="status">
                    Loading authorization activity…
                  </p>
                ) : activityError ? (
                  <>
                    <p className="workspace-error" role="alert">
                      {activityError}
                    </p>
                    <button
                      type="button"
                      className="workspace-button workspace-button-secondary"
                      onClick={() => setActivityRetry((retry) => retry + 1)}
                    >
                      Retry activity
                    </button>
                  </>
                ) : loadedActivity.length ? (
                  <ol className="user-drawer-activity-list">
                    {loadedActivity.map((event) => (
                      <li key={event.id}>
                        <strong>{event.action ?? "Authorization event"}</strong>
                        <span>
                          Actor:{" "}
                          {event.userId === userId
                            ? title
                            : "Actor unavailable"}
                        </span>
                        <span>
                          {event.decision ? `${event.decision} · ` : ""}
                          {event.permissionId ?? "Permission unavailable"}
                        </span>
                        <span>
                          {[event.resourceType, event.resourceId]
                            .filter(Boolean)
                            .join(" · ") || "Resource unavailable"}
                        </span>
                        <time>
                          {event.createdAt
                            ? formatDate(event.createdAt)
                            : "Time unavailable"}
                        </time>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="workspace-empty">
                    No authorization events were returned for this account.
                  </p>
                )}
                {canViewActivity && !activityLoading && (
                  <p className="user-drawer-limitation">
                    Showing up to 50 authorization events initiated by this
                    account, not a complete account history. Status changes and
                    other security events are not available through this
                    endpoint.
                  </p>
                )}
              </section>
            )}

            {canManageStatus && availableActions.length > 0 && (
              <section className="user-drawer-actions">
                <h3>Account actions</h3>
                {detailError && (
                  <p className="workspace-error" role="alert">
                    {detailError}
                  </p>
                )}
                <label>
                  Reason for status change
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    minLength={3}
                    maxLength={500}
                    rows={3}
                    placeholder="A reason is required and recorded by the server"
                    disabled={saving}
                  />
                </label>
                <div className="user-drawer-action-buttons">
                  {availableActions.map((statusAction, index) => {
                    const primary =
                      statusAction === "reinstate" ||
                      statusAction === "reactivate";
                    return (
                      <button
                        key={statusAction}
                        type="button"
                        disabled={saving || reason.trim().length < 3}
                        className={
                          primary
                            ? "workspace-button workspace-button-primary"
                            : "workspace-button workspace-button-danger"
                        }
                        onClick={() => void submitStatusAction(statusAction)}
                      >
                        {saving && action === statusAction
                          ? "Saving…"
                          : `${index > 0 ? "Also " : ""}${statusAction.replaceAll("_", " ")}`}
                      </button>
                    );
                  })}
                </div>
                <p className="workspace-form-note">
                  Available only with <code>admin.users.suspend</code>. The
                  server authorizes and records each status change.
                </p>
              </section>
            )}
          </>
        ) : (
          <div
            className="user-drawer-loading"
            role={detailError ? "alert" : "status"}
          >
            {detailError ? (
              <>
                <p>{detailError}</p>
                <button
                  type="button"
                  className="workspace-button workspace-button-secondary"
                  onClick={() => {
                    setDetailErrorState(null);
                    setDetailRetry((retry) => retry + 1);
                  }}
                >
                  Retry
                </button>
              </>
            ) : (
              "Loading user record…"
            )}
          </div>
        )}
      </aside>
    </dialog>
  );
}
