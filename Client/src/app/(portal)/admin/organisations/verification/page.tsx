"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Organisation = {
  id: string;
  name: string;
  category?: string;
  description?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  city?: string;
  county?: string;
  country?: string;
  verificationStatus: string;
  createdAt: string;
};
type Document = {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  documentType: string;
  status: string;
  createdAt: string;
};
const PAGE_SIZE = 20;
const errorText = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function OrganisationVerificationPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Organisation[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Organisation | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [decision, setDecision] = useState("approved");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
    });
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    void apiFetch<{ rows: Organisation[]; total: number } | Organisation[]>(
      `/profile/admin/organization-verification-queue?${query}`,
    ).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setRows([]);
        setTotal(0);
        setError(errorText(result));
        setLoading(false);
        return;
      }
      const data = result.data;
      if (Array.isArray(data)) {
        setRows(data);
        setTotal(data.length);
      } else if (data && "rows" in data && Array.isArray(data.rows)) {
        setRows(data.rows);
        setTotal(data.total);
      } else {
        setRows([]);
        setTotal(0);
        setError(
          "The organisation verification API returned an unexpected response.",
        );
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [offset, reloadKey, search, status]);

  const openItem = async (item: Organisation) => {
    setSelected(item);
    setDocuments([]);
    setActionError("");
    setNotice("");
    const result = await apiFetch<Document[]>(
      `/profile/admin/organizations/${item.id}/verification-documents`,
    );
    if (result.ok && Array.isArray(result.data)) setDocuments(result.data);
    else
      setActionError(
        result.ok
          ? "Verification documents returned an unexpected response."
          : errorText(result),
      );
  };

  const submitDecision = async () => {
    if (!selected || submitting) return;
    if (
      (decision === "rejected" || decision === "request_changes") &&
      !reason.trim()
    ) {
      setActionError(
        decision === "rejected"
          ? "A rejection reason is required."
          : "Requested changes are required.",
      );
      return;
    }
    setSubmitting(true);
    setActionError("");
    setNotice("");
    const body: Record<string, unknown> = {
      decision,
      reviewNotes: reason.trim() || undefined,
    };
    if (decision === "rejected") body.rejectionReason = reason.trim();
    if (decision === "request_changes") body.requestedChanges = reason.trim();
    const result = await apiFetch(
      `/profile/admin/organizations/${selected.id}/review`,
      { method: "POST", body: JSON.stringify(body) },
    );
    setSubmitting(false);
    if (!result.ok) {
      setActionError(errorText(result));
      return;
    }
    setNotice("Organisation verification decision saved.");
    setSelected(null);
    setReason("");
    setReloadKey((key) => key + 1);
  };

  const openDocument = async (document: Document) => {
    const result = await apiFetch<{ url: string }>(
      `/profile/admin/verification-documents/${document.id}/download-url`,
    );
    if (!result.ok) {
      setActionError(errorText(result));
      return;
    }
    window.open(result.data.url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Verification"
        title="Organisation verification"
        description="Review organisation submissions separately from individual provider verification."
      />
      <form
        className="workspace-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setReloadKey((key) => key + 1);
        }}
      >
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Organisation, registration, email or phone"
        />
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">All supported states</option>
          <option value="in_review">In review</option>
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
        </select>
        <button
          className="workspace-button workspace-button-primary"
          type="submit"
        >
          Search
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
            <h2>Organisation queue</h2>
            <p>{total} matching organisations</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading organisation verification queue…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No organisations match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Organisation</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      <small>
                        {item.contactEmail || item.contactPhone || item.id}
                      </small>
                    </td>
                    <td>{item.category || "Unavailable"}</td>
                    <td>
                      <span className="workspace-status">
                        {item.verificationStatus.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{new Date(item.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="workspace-inline-link workspace-link-button"
                        onClick={() => void openItem(item)}
                      >
                        Review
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
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => setOffset((value) => value + PAGE_SIZE)}
          >
            Next
          </button>
        </div>
      </section>
      {selected && (
        <section className="workspace-panel" aria-label="Organisation review">
          <div className="workspace-panel-heading">
            <div>
              <h2>{selected.name}</h2>
              <p>
                {selected.category || "Organisation"} ·{" "}
                {selected.verificationStatus}
              </p>
            </div>
          </div>
          {actionError && <WorkspaceError message={actionError} />}
          <dl className="workspace-detail-grid">
            <div>
              <dt>Organisation ID</dt>
              <dd>{selected.id}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>
                {[
                  selected.address,
                  selected.city,
                  selected.county,
                  selected.country,
                ]
                  .filter(Boolean)
                  .join(", ") || "Unavailable"}
              </dd>
            </div>
          </dl>
          <h3>Verification documents</h3>
          {documents.length === 0 ? (
            <WorkspaceEmpty message="No verification documents are available." />
          ) : (
            <ul>
              {documents.map((document) => (
                <li key={document.id}>
                  <button
                    className="workspace-inline-link workspace-link-button"
                    onClick={() => void openDocument(document)}
                  >
                    {document.fileName}
                  </button>
                  <small>
                    {" "}
                    {document.documentType} · {document.status}
                  </small>
                </li>
              ))}
            </ul>
          )}
          <label>
            Decision
            <select
              value={decision}
              onChange={(event) => setDecision(event.target.value)}
            >
              <option value="approved">Approve</option>
              <option value="rejected">Reject</option>
              <option value="request_changes">Request changes</option>
            </select>
          </label>
          <label>
            Reason or review notes
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
            />
          </label>
          <div className="workspace-panel-actions">
            <button
              className="workspace-button workspace-button-secondary"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
            <button
              className="workspace-button workspace-button-primary"
              disabled={submitting}
              onClick={() => void submitDecision()}
            >
              {submitting ? "Saving…" : "Save decision"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
