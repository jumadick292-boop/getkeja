"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { AdminUserDrawer } from "@/components/admin-user-drawer";

type AdminUser = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  accountStatus: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  mfaEnabled: boolean;
  createdAt: string;
};

function isAdminUser(value: unknown): value is AdminUser {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.email === "string" &&
    typeof record.accountStatus === "string" &&
    typeof record.emailVerified === "boolean" &&
    typeof record.phoneVerified === "boolean" &&
    typeof record.mfaEnabled === "boolean" &&
    typeof record.createdAt === "string"
  );
}

function formatApiError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

const statuses = [
  "pending_verification",
  "active",
  "suspended",
  "locked",
  "deactivated",
  "deleted",
];

export default function AdminUsersPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const submittedSearch = searchParams.get("search")?.trim() ?? "";
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [status, setStatus] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const requestId = useRef(0);
  const requestKey = `${offset}|${status}|${submittedSearch}|${reloadKey}`;
  const effectiveLoading = loading || loadedRequestKey !== requestKey;

  useEffect(() => {
    let active = true;
    const currentRequestId = ++requestId.current;
    const query = new URLSearchParams({ limit: "51", offset: String(offset) });
    if (submittedSearch) query.set("search", submittedSearch);
    if (status) query.set("status", status);

    const loadUsers = async () => {
      const result = await apiFetch<AdminUser[]>(`/auth/admin/users?${query}`);
      if (!active || currentRequestId !== requestId.current) return;
      if (
        result.ok &&
        Array.isArray(result.data) &&
        result.data.every(isAdminUser)
      ) {
        setUsers(result.data.slice(0, 50));
        setHasNextPage(result.data.length > 50);
        setError("");
      } else {
        setUsers([]);
        setHasNextPage(false);
        setError(
          result.ok
            ? "The Admin users API returned an unexpected response."
            : formatApiError(result),
        );
      }
      setLoadedRequestKey(requestKey);
      setLoading(false);
    };
    void loadUsers();
    return () => {
      active = false;
    };
  }, [offset, reloadKey, requestKey, status, submittedSearch]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setOffset(0);
    const formData = new FormData(event.currentTarget);
    const query = String(formData.get("search") ?? "").trim();
    router.replace(
      query
        ? `/admin/users?search=${encodeURIComponent(query)}`
        : "/admin/users",
    );
    if (query === submittedSearch) {
      setReloadKey((key) => key + 1);
    }
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Accounts"
        title="User management"
        description="Search account records and review their current status. Changes are submitted to the administrator API."
      />
      <form className="workspace-filters" onSubmit={submitSearch}>
        <label className="workspace-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search users</span>
          <input
            key={submittedSearch}
            name="search"
            defaultValue={submittedSearch}
            placeholder="Search name or email"
          />
        </label>
        <label className="workspace-select-label">
          <span className="sr-only">Filter by account status</span>
          <select
            value={status}
            onChange={(event) => {
              setLoading(true);
              setError("");
              setOffset(0);
              setStatus(event.target.value);
            }}
          >
            <option value="">All statuses</option>
            {statuses.map((item) => (
              <option value={item} key={item}>
                {item.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <button
          className="workspace-button workspace-button-primary"
          type="submit"
        >
          Search accounts
        </button>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Account directory</h2>
            <p>Account records returned by the existing Admin API.</p>
          </div>
          <span className="workspace-count">
            {effectiveLoading ? "Loading…" : `${users.length} accounts`}
          </span>
        </div>
        {error ? (
          <div className="workspace-empty">
            <button
              type="button"
              className="workspace-button workspace-button-secondary"
              onClick={() => {
                setError("");
                setLoading(true);
                setReloadKey((key) => key + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : effectiveLoading ? (
          <WorkspaceEmpty message="Loading account records…" />
        ) : users.length === 0 ? (
          <WorkspaceEmpty message="No accounts match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Status</th>
                  <th>Verification</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <strong>
                        {[account.firstName, account.lastName]
                          .filter(Boolean)
                          .join(" ") || "Account"}
                      </strong>
                      <small>{account.email}</small>
                    </td>
                    <td>
                      <span className="workspace-status">
                        {account.accountStatus.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      <span className="workspace-table-detail">
                        {account.emailVerified ? "Email" : ""}
                        {account.emailVerified && account.phoneVerified
                          ? " · "
                          : ""}
                        {account.phoneVerified ? "Phone" : ""}
                        {!account.emailVerified && !account.phoneVerified
                          ? "Not verified"
                          : ""}
                      </span>
                    </td>
                    <td>{new Date(account.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button
                        type="button"
                        className="workspace-inline-link workspace-link-button"
                        onClick={() => setSelectedUserId(account.id)}
                      >
                        Open record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!effectiveLoading && !error && (
          <div className="workspace-pagination">
            <span>
              {users.length
                ? `Showing ${offset + 1}–${offset + users.length}`
                : "No records on this page"}
            </span>
            <div>
              <button
                type="button"
                className="workspace-button workspace-button-secondary"
                disabled={effectiveLoading || offset === 0}
                onClick={() => {
                  setLoading(true);
                  setOffset((current) => Math.max(0, current - 50));
                }}
              >
                Previous
              </button>
              <button
                type="button"
                className="workspace-button workspace-button-secondary"
                disabled={effectiveLoading || !hasNextPage}
                onClick={() => {
                  setLoading(true);
                  setOffset((current) => current + 50);
                }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
      {selectedUserId && (
        <AdminUserDrawer
          key={selectedUserId}
          userId={selectedUserId}
          onClose={() => setSelectedUserId(null)}
          onUpdated={() => {
            setError("");
            setLoading(true);
            setReloadKey((key) => key + 1);
          }}
        />
      )}
    </>
  );
}
