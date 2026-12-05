"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Complaint = {
  id: string;
  resourceDomain: string;
  resourceId: string;
  customerUserId: string;
  providerProfileId: string;
  providerOrganisationId?: string | null;
  reasonId: string;
  description: string;
  status: string;
  assignedAdminUserId?: string | null;
  resolutionSummary?: string | null;
  createdAt: string;
  updatedAt: string;
};
type ComplaintDetail = Complaint & {
  messages: {
    id: string;
    authorUserId: string;
    authorRole: string;
    body: string;
    documentIds: string[];
    createdAt: string;
  }[];
  correctiveActions: {
    id: string;
    recordedBy: string;
    action: string;
    createdAt: string;
  }[];
  history: {
    id: string;
    previousStatus?: string | null;
    newStatus: string;
    changedBy: string;
    reason?: string | null;
    createdAt: string;
  }[];
  internalNotes?: {
    id: string;
    authorUserId: string;
    body: string;
    createdAt: string;
  }[];
};
const PAGE_SIZE = 20;
const statuses = [
  "submitted",
  "acknowledged",
  "under_review",
  "awaiting_customer_information",
  "awaiting_provider_response",
  "resolution_proposed",
  "resolved",
  "escalated",
  "closed",
];
const errorText = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function ComplaintsPage() {
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<ComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [reason, setReason] = useState("");
  const [resolution, setResolution] = useState("");
  const [note, setNote] = useState("");
  const [assignee, setAssignee] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
    });
    if (status) query.set("status", status);
    void apiFetch<Complaint[]>(`/complaints/admin/queue?${query}`).then(
      (result) => {
        if (!active) return;
        if (result.ok && Array.isArray(result.data)) setRows(result.data);
        else {
          setRows([]);
          setError(
            result.ok
              ? "The complaints API returned an unexpected response."
              : errorText(result),
          );
        }
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [offset, reloadKey, status]);

  const openCase = async (item: Complaint) => {
    setActionError("");
    setNotice("");
    const result = await apiFetch<ComplaintDetail>(`/complaints/${item.id}`);
    if (!result.ok) {
      setActionError(errorText(result));
      return;
    }
    setSelected(result.data);
    setNextStatus("");
    setAssignee(result.data.assignedAdminUserId || "");
  };

  const runAction = async (
    path: string,
    body: Record<string, unknown>,
    method = "POST",
  ) => {
    if (!selected || submitting) return;
    setSubmitting(true);
    setActionError("");
    setNotice("");
    const result = await apiFetch<ComplaintDetail>(path, {
      method,
      body: JSON.stringify(body),
    });
    setSubmitting(false);
    if (!result.ok) {
      setActionError(errorText(result));
      return;
    }
    setSelected(result.data);
    setNotice("Complaint updated.");
    setReloadKey((key) => key + 1);
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Operations"
        title="Complaints & reports"
        description="Manage real complaint cases using the existing support and complaint lifecycle."
      />
      <form
        className="workspace-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setReloadKey((key) => key + 1);
        }}
      >
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">All statuses</option>
          {statuses.map((item) => (
            <option value={item} key={item}>
              {item.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <button
          className="workspace-button workspace-button-primary"
          type="submit"
        >
          Apply filter
        </button>
      </form>
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Complaint queue</h2>
            <p>Cases returned by the platform complaint API</p>
          </div>
          <span className="workspace-count">
            {loading ? "Loading…" : `${rows.length} cases`}
          </span>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading complaints…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No complaints match this filter." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Related domain</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.reasonId}</strong>
                      <small>{item.id}</small>
                    </td>
                    <td>{item.resourceDomain}</td>
                    <td>
                      <span className="workspace-status">
                        {item.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{item.assignedAdminUserId || "Unassigned"}</td>
                    <td>{new Date(item.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="workspace-inline-link workspace-link-button"
                        onClick={() => void openCase(item)}
                      >
                        Open case
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="workspace-pagination">
          <button
            className="workspace-button workspace-button-secondary"
            disabled={offset === 0}
            onClick={() => setOffset((value) => Math.max(0, value - PAGE_SIZE))}
          >
            Previous
          </button>
          <span>Page {Math.floor(offset / PAGE_SIZE) + 1}</span>
          <button
            className="workspace-button workspace-button-secondary"
            disabled={rows.length < PAGE_SIZE}
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
          >
            Next
          </button>
        </div>
      </section>
      {selected && (
        <section className="workspace-panel" aria-label="Complaint detail">
          <div className="workspace-panel-heading">
            <div>
              <h2>Complaint {selected.id}</h2>
              <p>
                {selected.resourceDomain} ·{" "}
                {selected.status.replaceAll("_", " ")}
              </p>
            </div>
          </div>
          {actionError && <WorkspaceError message={actionError} />}
          <dl className="workspace-detail-grid">
            <div>
              <dt>Reporter</dt>
              <dd>{selected.customerUserId}</dd>
            </div>
            <div>
              <dt>Provider profile</dt>
              <dd>{selected.providerProfileId}</dd>
            </div>
            <div>
              <dt>Organisation</dt>
              <dd>{selected.providerOrganisationId || "None"}</dd>
            </div>
            <div>
              <dt>Related resource</dt>
              <dd>{selected.resourceId}</dd>
            </div>
          </dl>
          <h3>Description</h3>
          <p>{selected.description}</p>
          <h3>Status history</h3>
          {selected.history.length ? (
            <ul>
              {selected.history.map((item) => (
                <li key={item.id}>
                  <strong>
                    {item.previousStatus || "new"} → {item.newStatus}
                  </strong>
                  <small>
                    {" "}
                    {item.reason || "No reason"} ·{" "}
                    {new Date(item.createdAt).toLocaleString()}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No status history was returned." />
          )}
          <h3>Messages</h3>
          {selected.messages.length ? (
            <ul>
              {selected.messages.map((item) => (
                <li key={item.id}>
                  <strong>{item.authorRole}</strong>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No case messages." />
          )}
          <h3>Internal notes</h3>
          {selected.internalNotes?.length ? (
            <ul>
              {selected.internalNotes.map((item) => (
                <li key={item.id}>{item.body}</li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No private investigation notes." />
          )}
          <label>
            Next status
            <select
              value={nextStatus}
              onChange={(event) => setNextStatus(event.target.value)}
            >
              <option value="">Choose an allowed transition</option>
              {statuses.map((item) => (
                <option key={item} value={item}>
                  {item.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Transition reason
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
            />
          </label>
          {nextStatus === "resolved" && (
            <label>
              Resolution summary
              <textarea
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
                rows={3}
              />
            </label>
          )}
          <button
            className="workspace-button workspace-button-primary"
            disabled={submitting || !nextStatus}
            onClick={() =>
              void runAction(`/complaints/${selected.id}/status`, {
                to: nextStatus,
                reason: reason.trim() || undefined,
                resolutionSummary: resolution.trim() || undefined,
              })
            }
          >
            {submitting ? "Saving…" : "Change status"}
          </button>
          <label>
            Internal investigation note
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
            />
          </label>
          <button
            className="workspace-button workspace-button-secondary"
            disabled={submitting || !note.trim()}
            onClick={() =>
              void runAction(`/complaints/${selected.id}/internal-notes`, {
                body: note.trim(),
              })
            }
          >
            Add private note
          </button>
          <label>
            Assign to administrator user ID
            <input
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
              placeholder="UUID"
            />
          </label>
          <button
            className="workspace-button workspace-button-secondary"
            disabled={submitting || !assignee.trim()}
            onClick={() =>
              void runAction(`/complaints/${selected.id}/assign`, {
                adminUserId: assignee.trim(),
              })
            }
          >
            Assign case
          </button>
          <div className="workspace-panel-actions">
            <button
              className="workspace-button workspace-button-secondary"
              onClick={() => setSelected(null)}
            >
              Close case detail
            </button>
          </div>
        </section>
      )}
    </>
  );
}
