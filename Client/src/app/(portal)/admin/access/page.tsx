"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

type Role = {
  id: string;
  name: string;
  description?: string | null;
  isSystem: boolean;
  isPubliclyAssignable: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type Permission = {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  isSystem: boolean;
};

type AccessData = {
  retryKey: number;
  roles: Role[];
  permissions: Permission[];
  assignedByRole: Record<string, string[]>;
  error: string;
};

type ApiFailure = {
  ok: false;
  status?: number;
  message: string;
};

const EMPTY_ROLES: Role[] = [];
const EMPTY_PERMISSIONS: Permission[] = [];
const EMPTY_ROLE_ASSIGNMENTS: Record<string, string[]> = {};

function apiError(result: ApiFailure) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRole(value: unknown): value is Role {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.description === undefined ||
      value.description === null ||
      typeof value.description === "string") &&
    typeof value.isSystem === "boolean" &&
    typeof value.isPubliclyAssignable === "boolean"
  );
}

function isPermission(value: unknown): value is Permission {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (value.description === undefined ||
      value.description === null ||
      typeof value.description === "string") &&
    typeof value.category === "string" &&
    typeof value.isSystem === "boolean"
  );
}

function sortIds(ids: string[]) {
  return [...ids].sort();
}

export default function AdminAccessPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AccessData | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [search, setSearch] = useState("");
  const [draftState, setDraftState] = useState<{
    roleId: string;
    ids: string[];
  } | null>(null);
  const [metadataDraft, setMetadataDraft] = useState<{
    roleId: string;
    name: string;
    description: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createName, setCreateName] = useState("");
  const [createId, setCreateId] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const createDialogRef = useRef<HTMLDialogElement>(null);
  const savingRef = useRef(false);
  const selectedRoleRef = useRef("");
  const canManageRoles =
    user?.permissions?.includes("admin.roles.manage") ?? false;
  const canManagePermissions =
    user?.permissions?.includes("admin.permissions.manage") ?? false;
  const isSuperAdmin = user?.globalRoles?.includes("super_admin") ?? false;
  const isLoading = data?.retryKey !== retryKey;
  const roles = data?.retryKey === retryKey ? data.roles : EMPTY_ROLES;
  const permissions =
    data?.retryKey === retryKey ? data.permissions : EMPTY_PERMISSIONS;
  const assignedByRole =
    data?.retryKey === retryKey ? data.assignedByRole : EMPTY_ROLE_ASSIGNMENTS;
  const directoryError = data?.retryKey === retryKey ? data.error : "";
  const selectedRole = roles.find((role) => role.id === selectedRoleId) ?? null;
  const assignedIds = selectedRole
    ? (assignedByRole[selectedRole.id] ?? [])
    : [];
  const draftIds =
    draftState?.roleId === selectedRoleId ? draftState.ids : assignedIds;
  const metadata =
    metadataDraft?.roleId === selectedRoleId
      ? metadataDraft
      : selectedRole
        ? {
            roleId: selectedRole.id,
            name: selectedRole.name,
            description: selectedRole.description ?? "",
          }
        : null;
  const roleAssignedToCurrentAdmin =
    selectedRole !== null && (user?.roles?.includes(selectedRole.id) ?? false);
  const canManageSelectedRole =
    canManageRoles &&
    !directoryError &&
    !roleAssignedToCurrentAdmin &&
    (!selectedRole?.isSystem || isSuperAdmin);
  const canEditSelectedPermissions =
    canManagePermissions &&
    !directoryError &&
    !roleAssignedToCurrentAdmin &&
    (!selectedRole?.isSystem || isSuperAdmin);

  const filteredRoles = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return roles;
    return roles.filter((role) =>
      [role.id, role.name, role.description ?? ""].some((value) =>
        value.toLocaleLowerCase().includes(query),
      ),
    );
  }, [roles, search]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const permission of permissions) {
      const category = permission.category || "uncategorized";
      groups.set(category, [...(groups.get(category) ?? []), permission]);
    }
    return [...groups.entries()];
  }, [permissions]);

  useEffect(() => {
    let active = true;
    const loadAccessData = async () => {
      const [roleResult, permissionResult] = await Promise.all([
        apiFetch<{ roles: Role[] }>("/auth/admin/roles"),
        apiFetch<{ permissions: Permission[] }>("/auth/admin/permissions"),
      ]);
      if (!active) return;

      const rolePayloadValid =
        roleResult.ok &&
        Array.isArray(roleResult.data?.roles) &&
        roleResult.data.roles.every(isRole);
      const permissionPayloadValid =
        permissionResult.ok &&
        Array.isArray(permissionResult.data?.permissions) &&
        permissionResult.data.permissions.every(isPermission);
      const failures = [
        !roleResult.ok
          ? apiError(roleResult)
          : !rolePayloadValid
            ? "The Admin roles API returned an unexpected response."
            : "",
        !permissionResult.ok
          ? apiError(permissionResult)
          : !permissionPayloadValid
            ? "The Admin permissions API returned an unexpected response."
            : "",
      ].filter(Boolean);
      const loadedRoles = rolePayloadValid ? roleResult.data.roles : [];
      const loadedPermissions = permissionPayloadValid
        ? permissionResult.data.permissions
        : [];
      const rolePermissionResults = await Promise.all(
        loadedRoles.map(async (role) => {
          const result = await apiFetch<{ permissions: Permission[] }>(
            `/auth/admin/roles/${encodeURIComponent(role.id)}/permissions`,
          );
          if (!result.ok) {
            return { roleId: role.id, error: apiError(result), ids: [] };
          }
          if (
            !Array.isArray(result.data?.permissions) ||
            !result.data.permissions.every(isPermission)
          ) {
            return {
              roleId: role.id,
              error:
                "The role permissions API returned an unexpected response.",
              ids: [],
            };
          }
          return {
            roleId: role.id,
            error: "",
            ids: result.data.permissions.map(({ id }) => id),
          };
        }),
      );
      if (!active) return;

      for (const result of rolePermissionResults) {
        if (result.error) {
          failures.push(`${result.roleId}: ${result.error}`);
        }
      }
      const nextData = {
        retryKey,
        roles: failures.length ? [] : loadedRoles,
        permissions: failures.length ? [] : loadedPermissions,
        assignedByRole: failures.length
          ? {}
          : Object.fromEntries(
              rolePermissionResults.map(({ roleId, ids }) => [roleId, ids]),
            ),
        error: failures.join(" "),
      };
      setData(nextData);
      if (
        !selectedRoleRef.current ||
        !loadedRoles.some((role) => role.id === selectedRoleRef.current)
      ) {
        const nextRoleId = loadedRoles[0]?.id ?? "";
        selectedRoleRef.current = nextRoleId;
        setSelectedRoleId(nextRoleId);
      }
    };
    void loadAccessData();
    return () => {
      active = false;
    };
  }, [retryKey]);

  useEffect(() => {
    const dialog = createDialogRef.current;
    if (!dialog) return;
    if (createOpen && !dialog.open) dialog.showModal();
    else if (!createOpen && dialog.open) dialog.close();
  }, [createOpen]);

  const retry = () => {
    setError("");
    setNotice("");
    setRetryKey((current) => current + 1);
  };

  const togglePermission = (permissionId: string) => {
    if (!selectedRole || !canEditSelectedPermissions || savingRef.current) {
      return;
    }
    setDraftState((current) => {
      const ids =
        current?.roleId === selectedRole.id
          ? current.ids
          : (assignedByRole[selectedRole.id] ?? []);
      return {
        roleId: selectedRole.id,
        ids: ids.includes(permissionId)
          ? ids.filter((id) => id !== permissionId)
          : [...ids, permissionId],
      };
    });
    setError("");
    setNotice("");
  };

  const savePermissionSet = async () => {
    if (
      !selectedRole ||
      directoryError ||
      !canEditSelectedPermissions ||
      !canManagePermissions ||
      savingRef.current
    ) {
      return;
    }
    const nextIds = sortIds(draftIds);
    if (nextIds.join("|") === sortIds(assignedIds).join("|")) return;
    const newSystemGrants = nextIds.filter(
      (id) =>
        permissions.some(
          (permission) => permission.id === id && permission.isSystem,
        ) && !assignedIds.includes(id),
    );
    const removedAdminGrants = assignedIds.filter(
      (id) => id.startsWith("admin.") && !nextIds.includes(id),
    );
    if (
      removedAdminGrants.includes("admin.roles.manage") &&
      roles.every(
        (role) =>
          role.id === selectedRole.id ||
          !(assignedByRole[role.id] ?? []).includes("admin.roles.manage"),
      )
    ) {
      setError(
        "Cannot remove the last configured admin.roles.manage grant. Preserve an administrative role-management path.",
      );
      return;
    }
    if (
      removedAdminGrants.includes("admin.permissions.manage") &&
      roles.every(
        (role) =>
          role.id === selectedRole.id ||
          !(assignedByRole[role.id] ?? []).includes("admin.permissions.manage"),
      )
    ) {
      setError(
        "Cannot remove the last configured admin.permissions.manage grant. Preserve an administrative permission-management path.",
      );
      return;
    }
    const confirmation = newSystemGrants.length
      ? `Confirm adding system permission(s) ${newSystemGrants.join(", ")} to ${selectedRole.name}? The backend will enforce system-permission restrictions.`
      : `Replace the assigned permission set for ${selectedRole.name}?`;
    if (!window.confirm(confirmation)) return;

    savingRef.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    const result = await apiFetch<{ success: boolean }>(
      `/auth/admin/roles/${encodeURIComponent(selectedRole.id)}/permissions`,
      {
        method: "PUT",
        body: JSON.stringify({ permissionIds: nextIds }),
      },
    );
    savingRef.current = false;
    setSaving(false);
    if (!result.ok) {
      setError(apiError(result));
      return;
    }
    if (!result.data?.success) {
      setError("The role permissions API did not confirm the update.");
      return;
    }

    setData((current) => {
      if (!current || current.retryKey !== retryKey) return current;
      return {
        ...current,
        assignedByRole: {
          ...current.assignedByRole,
          [selectedRole.id]: nextIds,
        },
      };
    });
    setDraftState({ roleId: selectedRole.id, ids: nextIds });
    setNotice("Role permissions were updated by the server.");
  };

  const saveRoleMetadata = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !selectedRole ||
      !metadata ||
      !canManageSelectedRole ||
      savingRef.current
    ) {
      return;
    }
    if (
      metadata.name.trim() === selectedRole.name &&
      metadata.description === (selectedRole.description ?? "")
    ) {
      return;
    }
    if (!window.confirm(`Save metadata changes for ${selectedRole.name}?`)) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    const result = await apiFetch<{ role: Role }>(
      `/auth/admin/roles/${encodeURIComponent(selectedRole.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          name: metadata.name.trim(),
          description: metadata.description || null,
        }),
      },
    );
    savingRef.current = false;
    setSaving(false);
    if (!result.ok) {
      setError(apiError(result));
      return;
    }
    if (!isRole(result.data?.role) || result.data.role.id !== selectedRole.id) {
      setError("The Admin roles API returned an unexpected update response.");
      return;
    }
    setData((current) => {
      if (!current || current.retryKey !== retryKey) return current;
      return {
        ...current,
        roles: current.roles.map((role) =>
          role.id === result.data.role.id ? result.data.role : role,
        ),
      };
    });
    setMetadataDraft(null);
    setNotice("Role details were updated by the server.");
  };

  const createRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManageRoles || createSaving || savingRef.current) return;
    const id = createId.trim();
    const name = createName.trim();
    if (!/^[a-z_]{1,50}$/.test(id)) {
      setCreateError(
        "Role ID must contain only lowercase letters and underscores (up to 50 characters).",
      );
      return;
    }
    if (!name || name.length > 100 || createDescription.length > 500) {
      setCreateError(
        "Provide a role name (up to 100 characters) and description (up to 500 characters).",
      );
      return;
    }
    if (!window.confirm(`Create the non-system, non-public role "${name}"?`)) {
      return;
    }
    savingRef.current = true;
    setCreateSaving(true);
    setCreateError("");
    const result = await apiFetch<{ role: Role }>("/auth/admin/roles", {
      method: "POST",
      body: JSON.stringify({
        id,
        name,
        description: createDescription || null,
        isSystem: false,
        isPubliclyAssignable: false,
      }),
    });
    savingRef.current = false;
    setCreateSaving(false);
    if (!result.ok) {
      setCreateError(apiError(result));
      return;
    }

    const newRole = result.data.role;
    if (!isRole(newRole) || newRole.id !== id) {
      setCreateError(
        "The Admin roles API returned an unexpected create response.",
      );
      return;
    }
    setData((current) => {
      if (!current || current.retryKey !== retryKey) return current;
      return {
        ...current,
        roles: [...current.roles, newRole].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
        assignedByRole: {
          ...current.assignedByRole,
          [newRole.id]: [],
        },
      };
    });
    setSelectedRoleId(newRole.id);
    selectedRoleRef.current = newRole.id;
    setDraftState({ roleId: newRole.id, ids: [] });
    setCreateOpen(false);
    setCreateName("");
    setCreateId("");
    setCreateDescription("");
    setNotice("Role created by the server.");
  };

  const permissionRoleGrantCount = (permissionId: string) =>
    roles.filter((role) =>
      (assignedByRole[role.id] ?? []).includes(permissionId),
    ).length;

  return (
    <>
      <WorkspaceHeading
        eyebrow="Access control"
        title="Roles & permissions"
        description="Review role definitions and permission grants returned by the Admin authorization API."
      />
      {error && <WorkspaceError message={error} />}
      {directoryError && <WorkspaceError message={directoryError} />}
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}
      {(error || directoryError) && (
        <button
          type="button"
          className="workspace-button workspace-button-secondary"
          onClick={retry}
        >
          Retry role and permission data
        </button>
      )}

      <section className="admin-access-workspace">
        <aside className="workspace-panel admin-role-directory">
          <div className="workspace-panel-heading admin-role-directory-heading">
            <div>
              <h2>Role directory</h2>
              <p>
                {isLoading ? "Loading roles…" : `${filteredRoles.length} roles`}
              </p>
            </div>
            {canManageRoles && (
              <button
                type="button"
                className="workspace-button workspace-button-primary"
                onClick={() => {
                  setCreateError("");
                  setCreateOpen(true);
                }}
              >
                Create role
              </button>
            )}
          </div>
          <label className="admin-role-search">
            <span className="sr-only">Search roles</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search role name or ID"
            />
          </label>
          {isLoading ? (
            <WorkspaceEmpty message="Loading roles and permissions…" />
          ) : directoryError ? (
            <WorkspaceEmpty message="Role and permission details are unavailable. Retry the request to review current data." />
          ) : roles.length === 0 ? (
            <WorkspaceEmpty message="No roles were returned by the API." />
          ) : filteredRoles.length === 0 ? (
            <WorkspaceEmpty message="No roles match this search." />
          ) : (
            <ul className="admin-role-list" aria-label="Roles">
              {filteredRoles.map((role) => {
                const rolePermissionIds = assignedByRole[role.id] ?? [];
                const count = rolePermissionIds.length;
                const permissionNames = rolePermissionIds
                  .slice(0, 2)
                  .map(
                    (permissionId) =>
                      permissions.find(
                        (permission) => permission.id === permissionId,
                      )?.name ?? permissionId,
                  );
                return (
                  <li key={role.id}>
                    <button
                      type="button"
                      className={`admin-role-list-item${selectedRoleId === role.id ? " is-selected" : ""}`}
                      aria-current={
                        selectedRoleId === role.id ? "true" : undefined
                      }
                      onClick={() => {
                        selectedRoleRef.current = role.id;
                        setSelectedRoleId(role.id);
                        setDraftState(null);
                        setMetadataDraft(null);
                        setError("");
                        setNotice("");
                      }}
                    >
                      <span className="admin-role-list-title">
                        <strong>{role.name}</strong>
                        <small>{role.id}</small>
                      </span>
                      <small className="admin-role-list-description">
                        {role.description || "No description provided."}
                      </small>
                      <span className="admin-role-list-meta">
                        <span className="workspace-status">
                          {role.isSystem ? "System" : "Custom"}
                        </span>
                        <span>{count} permissions</span>
                      </span>
                      <small className="admin-role-list-grants">
                        {permissionNames.length
                          ? `${permissionNames.join(", ")}${count > permissionNames.length ? ` +${count - permissionNames.length} more` : ""}`
                          : "No permissions assigned"}
                      </small>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="admin-role-directory-note">
            Role assignment visibility is unavailable from the current API. No
            active/inactive role status is returned; the directory shows
            system/custom classification. Public assignability is displayed
            only; this workspace does not create public or registration roles.
          </p>
        </aside>

        <section className="workspace-panel admin-role-details">
          {!selectedRole ? (
            <WorkspaceEmpty message="Choose a role to review its details." />
          ) : (
            <>
              <div className="workspace-panel-heading admin-role-detail-heading">
                <div>
                  <p className="workspace-eyebrow">Role details</p>
                  <h2>{selectedRole.name}</h2>
                  <p>
                    <code>{selectedRole.id}</code>
                  </p>
                </div>
                <div className="admin-role-badges">
                  <span className="workspace-status">
                    {selectedRole.isSystem ? "System role" : "Custom role"}
                  </span>
                  <span className="workspace-status">
                    {selectedRole.isPubliclyAssignable
                      ? "Publicly assignable"
                      : "Not publicly assignable"}
                  </span>
                </div>
              </div>

              {roleAssignedToCurrentAdmin && (
                <p className="user-drawer-limitation" role="status">
                  This role is assigned to your current account. Editing is
                  disabled to prevent self-escalation or loss of your own
                  access.
                </p>
              )}
              {selectedRole.isSystem && !isSuperAdmin && (
                <p className="user-drawer-limitation" role="status">
                  System role changes are available only to a super
                  administrator. The backend enforces this restriction.
                </p>
              )}

              <form className="admin-role-metadata" onSubmit={saveRoleMetadata}>
                <h3>Role metadata</h3>
                <label>
                  Name
                  <input
                    value={metadata?.name ?? ""}
                    maxLength={100}
                    required
                    disabled={!canManageSelectedRole || saving}
                    onChange={(event) =>
                      setMetadataDraft({
                        roleId: selectedRole.id,
                        name: event.target.value,
                        description: metadata?.description ?? "",
                      })
                    }
                  />
                </label>
                <label>
                  Description
                  <textarea
                    value={metadata?.description ?? ""}
                    maxLength={500}
                    rows={2}
                    disabled={!canManageSelectedRole || saving}
                    onChange={(event) =>
                      setMetadataDraft({
                        roleId: selectedRole.id,
                        name: metadata?.name ?? "",
                        description: event.target.value,
                      })
                    }
                  />
                </label>
                {canManageSelectedRole && (
                  <button
                    type="submit"
                    className="workspace-button workspace-button-secondary"
                    disabled={
                      saving ||
                      !metadata ||
                      (metadata.name.trim() === selectedRole.name &&
                        metadata.description ===
                          (selectedRole.description ?? ""))
                    }
                  >
                    {saving ? "Saving…" : "Save role details"}
                  </button>
                )}
              </form>

              <section className="admin-role-permissions">
                <div className="admin-role-permission-heading">
                  <div>
                    <h3>Permission grants</h3>
                    <p>
                      {assignedIds.length} assigned of {permissions.length}{" "}
                      permissions returned.
                    </p>
                  </div>
                  {canEditSelectedPermissions && (
                    <button
                      type="button"
                      className="workspace-button workspace-button-primary"
                      disabled={
                        saving ||
                        sortIds(draftIds).join("|") ===
                          sortIds(assignedIds).join("|")
                      }
                      onClick={() => void savePermissionSet()}
                    >
                      {saving ? "Saving…" : "Save permission set"}
                    </button>
                  )}
                </div>
                {!canManagePermissions && (
                  <p className="workspace-form-note">
                    Read-only: changes require{" "}
                    <code>admin.permissions.manage</code>.
                  </p>
                )}
                {canManagePermissions &&
                  !canEditSelectedPermissions &&
                  !roleAssignedToCurrentAdmin && (
                    <p className="workspace-form-note">
                      Permission changes for this role are unavailable to this
                      account.
                    </p>
                  )}
                {permissions.length === 0 ? (
                  <WorkspaceEmpty message="No permission records were returned." />
                ) : (
                  <div className="admin-permission-groups">
                    {groupedPermissions.map(([category, items]) => (
                      <fieldset
                        className="admin-permission-group"
                        key={category}
                      >
                        <legend>{category.replaceAll("_", " ")}</legend>
                        {items.map((permission) => {
                          const checked = draftIds.includes(permission.id);
                          const assigned = assignedIds.includes(permission.id);
                          const isLastAdminGrant =
                            assigned &&
                            (permission.id === "admin.roles.manage" ||
                              permission.id === "admin.permissions.manage") &&
                            permissionRoleGrantCount(permission.id) <= 1;
                          const protectedPrivilegeRemoval =
                            assigned && permission.isSystem;
                          const systemPermissionRestricted =
                            permission.isSystem &&
                            !selectedRole.isSystem &&
                            !isSuperAdmin &&
                            !checked;
                          const disabled =
                            !canEditSelectedPermissions ||
                            saving ||
                            systemPermissionRestricted ||
                            protectedPrivilegeRemoval ||
                            (isLastAdminGrant && checked);
                          return (
                            <label
                              className="workspace-permission-row"
                              key={permission.id}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={disabled}
                                onChange={() => togglePermission(permission.id)}
                              />
                              <span>
                                <strong>{permission.name}</strong>
                                <small>
                                  <code>{permission.id}</code>
                                  {permission.description
                                    ? ` · ${permission.description}`
                                    : ""}
                                </small>
                              </span>
                              <span
                                className={`workspace-permission-state${checked ? " is-assigned" : ""}`}
                              >
                                {checked ? "Assigned" : "Not assigned"}
                              </span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ))}
                  </div>
                )}
                {canManagePermissions && (
                  <p className="admin-role-safety-note">
                    The final configured <code>admin.roles.manage</code> and{" "}
                    <code>admin.permissions.manage</code> grants cannot be
                    removed in this UI. Other assigned system permissions also
                    cannot be removed here because the API does not expose
                    assignment impact. The API remains authoritative.
                  </p>
                )}
              </section>
            </>
          )}
        </section>
      </section>

      <dialog
        ref={createDialogRef}
        className="admin-role-create-dialog"
        aria-labelledby="admin-create-role-title"
        onCancel={(event) => {
          event.preventDefault();
          setCreateOpen(false);
        }}
        onClick={(event) => {
          if (event.target === createDialogRef.current) setCreateOpen(false);
        }}
      >
        <form className="admin-role-create-form" onSubmit={createRole}>
          <div className="admin-role-create-heading">
            <div>
              <p className="workspace-eyebrow">Access control</p>
              <h2 id="admin-create-role-title">Create role</h2>
            </div>
            <button
              type="button"
              className="user-drawer-close"
              aria-label="Close create role"
              onClick={() => setCreateOpen(false)}
            >
              ×
            </button>
          </div>
          {createError && (
            <p className="workspace-error" role="alert">
              {createError}
            </p>
          )}
          <div className="admin-role-field">
            <label htmlFor="admin-create-role-id">Role ID</label>
            <input
              id="admin-create-role-id"
              value={createId}
              onChange={(event) => setCreateId(event.target.value)}
              pattern="[a-z_]{1,50}"
              maxLength={50}
              required
              disabled={createSaving}
              autoComplete="off"
              aria-describedby="admin-create-role-id-note"
            />
            <small id="admin-create-role-id-note">
              Lowercase letters and underscores only. Cannot be changed later.
            </small>
          </div>
          <div className="admin-role-field">
            <label htmlFor="admin-create-role-name">Name</label>
            <input
              id="admin-create-role-name"
              value={createName}
              onChange={(event) => setCreateName(event.target.value)}
              maxLength={100}
              required
              disabled={createSaving}
            />
          </div>
          <div className="admin-role-field">
            <label htmlFor="admin-create-role-description">Description</label>
            <textarea
              id="admin-create-role-description"
              value={createDescription}
              onChange={(event) => setCreateDescription(event.target.value)}
              maxLength={500}
              rows={3}
              disabled={createSaving}
            />
          </div>
          <p className="admin-role-safety-note">
            New roles are created as non-system and not publicly assignable.
            Role assignment workflows are not included here.
          </p>
          <div className="admin-role-create-actions">
            <button
              type="button"
              className="workspace-button workspace-button-secondary"
              disabled={createSaving}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="workspace-button workspace-button-primary"
              disabled={createSaving || !canManageRoles}
            >
              {createSaving ? "Creating…" : "Create role"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
