"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "next/navigation";
import { WorkspaceError, WorkspaceHeading } from "@/components/admin-workspace";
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

function isUserDetail(value: unknown): value is UserDetail {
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
    Array.isArray(record.roles) &&
    record.roles.every((role) => typeof role === "string") &&
    Array.isArray(record.loginMethods) &&
    typeof record.createdAt === "string" &&
    typeof record.updatedAt === "string"
  );
}

const actionsByStatus: Record<string, string[]> = {
  active: ["suspend", "lock", "deactivate"],
  pending_verification: ["suspend", "lock", "deactivate"],
  suspended: ["reinstate"],
  locked: ["unlock"],
  deactivated: ["reactivate"],
};

export default function AdminUserDetailPage() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const { user } = useAuth();
  const [accountState, setAccountState] = useState<{
    userId: string;
    account: UserDetail;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    userId: string;
    message: string;
  } | null>(null);
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  const account = accountState?.userId === userId ? accountState.account : null;
  const error = errorState?.userId === userId ? errorState.message : "";
  const loading = account === null && !error;
  const canManageStatus =
    user?.permissions?.includes("admin.users.suspend") ?? false;

  useEffect(() => {
    let active = true;
    const loadAccount = async () => {
      const result = await apiFetch<UserDetail>(
        `/auth/admin/users/${encodeURIComponent(userId)}`,
      );
      if (!active) return;
      if (result.ok && isUserDetail(result.data)) {
        setAccountState({ userId, account: result.data });
      } else {
        setErrorState({
          userId,
          message: result.ok
            ? "The Admin user API returned an unexpected response."
            : `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
        });
      }
    };
    void loadAccount();
    return () => {
      active = false;
    };
  }, [retryKey, userId]);

  const submitAction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !account ||
      account.id === user?.id ||
      !canManageStatus ||
      !action ||
      reason.trim().length < 3
    ) {
      return;
    }
    const confirmed = window.confirm(
      `Confirm ${action} for ${account.email}? This will change account access.`,
    );
    if (!confirmed) return;
    setSaving(true);
    setErrorState(null);
    setNotice("");
    const result = await apiFetch<{ accountStatus: string }>(
      `/auth/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ action, reason: reason.trim() }),
      },
    );
    setSaving(false);
    if (!result.ok) {
      setErrorState({
        userId,
        message: `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
      });
      return;
    }
    if (typeof result.data?.accountStatus !== "string") {
      setErrorState({
        userId,
        message:
          "The status request was accepted but returned an unexpected response. Refresh the record before continuing.",
      });
      return;
    }
    setNotice("Account status updated by the server.");
    setAction("");
    setReason("");
    setAccountState((current) =>
      current?.userId === userId
        ? {
            ...current,
            account: {
              ...current.account,
              accountStatus: result.data.accountStatus,
            },
          }
        : current,
    );
  };

  if (loading) {
    return (
      <>
        <WorkspaceHeading eyebrow="Accounts" title="Account details" />
        <div className="workspace-empty">Loading account details…</div>
      </>
    );
  }

  if (!account) {
    return (
      <>
        <WorkspaceHeading eyebrow="Accounts" title="Account details" />
        {error && (
          <>
            <WorkspaceError message={error} />
            <button
              type="button"
              className="workspace-button workspace-button-secondary"
              onClick={() => {
                setErrorState(null);
                setAccountState(null);
                setRetryKey((current) => current + 1);
              }}
            >
              Retry
            </button>
          </>
        )}
        <Link className="workspace-inline-link" href="/admin/users">
          Return to user management
        </Link>
      </>
    );
  }

  const availableActions =
    account.id === user?.id
      ? []
      : (actionsByStatus[account.accountStatus] ?? []);
  return (
    <>
      <WorkspaceHeading
        eyebrow="Account record"
        title={
          [account.firstName, account.lastName].filter(Boolean).join(" ") ||
          account.email
        }
        description={account.email}
        action={{ href: "/admin/users", label: "Back to accounts" }}
      />
      {error && <WorkspaceError message={error} />}
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}
      <div className="workspace-detail-grid">
        <section className="workspace-panel">
          <div className="workspace-panel-heading">
            <div>
              <h2>Account information</h2>
              <p>Current server record</p>
            </div>
          </div>
          <dl className="workspace-definition-list">
            <div>
              <dt>Account ID</dt>
              <dd>{account.id}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span className="workspace-status">
                  {account.accountStatus.replaceAll("_", " ")}
                </span>
              </dd>
            </div>
            <div>
              <dt>Email verified</dt>
              <dd>{account.emailVerified ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt>Phone verified</dt>
              <dd>{account.phoneVerified ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt>MFA enabled</dt>
              <dd>{account.mfaEnabled ? "Yes" : "No"}</dd>
            </div>
            <div>
              <dt>Roles</dt>
              <dd>
                {account.roles.length
                  ? account.roles.join(", ")
                  : "None returned"}
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{new Date(account.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{new Date(account.updatedAt).toLocaleString()}</dd>
            </div>
          </dl>
        </section>
        {canManageStatus && availableActions.length > 0 && (
          <section className="workspace-panel workspace-action-panel">
            <div className="workspace-panel-heading">
              <div>
                <h2>Change account status</h2>
                <p>Provide a reason for the audit trail.</p>
              </div>
            </div>
            <form className="workspace-form" onSubmit={submitAction}>
              <label>
                Action
                <select
                  required
                  value={action}
                  onChange={(event) => setAction(event.target.value)}
                >
                  <option value="">Select an action</option>
                  {availableActions.map((item) => (
                    <option value={item} key={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reason
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={4}
                  placeholder="Explain why this change is needed"
                />
              </label>
              <p className="workspace-form-note">
                The server validates permission and status eligibility. No
                change is shown as complete until it responds successfully.
              </p>
              <button
                className="workspace-button workspace-button-primary"
                type="submit"
                disabled={saving || !action || reason.trim().length < 3}
              >
                {saving ? "Submitting…" : "Review and submit"}
              </button>
            </form>
          </section>
        )}
      </div>
    </>
  );
}
