"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type ProviderQueueItem = {
  id: string;
  profileCategory: string;
  fullName?: string | null;
  displayName?: string | null;
  businessName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  organisationId?: string | null;
  verificationStatus: string;
  submittedAt?: string | null;
  completionPercentage?: number;
  missingFields?: unknown;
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

function formatError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

export default function ProviderVerificationPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<ProviderQueueItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<ProviderQueueItem | null>(null);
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
    void apiFetch<
      ProviderQueueItem[] | { rows: ProviderQueueItem[]; total: number }
    >(`/profile/admin/verification-queue?${query}`).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setRows([]);
        setTotal(0);
        setError(formatError(result));
        setLoading(false);
        return;
      }
      const data = result.data;
      if (Array.isArray(data)) {
        setRows(data);
        setTotal(data.length);
      } else if (
        data &&
        Array.isArray(data.rows) &&
        typeof data.total === "number"
      ) {
        setRows(data.rows);
        setTotal(data.total);
      } else {
        setRows([]);
        setTotal(0);
        setError(
          "The provider verification API returned an unexpected response.",
        );
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [offset, reloadKey, search, status]);

  const openItem = async (item: ProviderQueueItem) => {
    setSelected(item);
    setDocuments([]);
    setActionError("");
    setNotice("");
    const result = await apiFetch<Document[]>(
      `/profile/admin/profiles/${item.id}/verification-documents`,
    );
    if (result.ok && Array.isArray(result.data)) setDocuments(result.data);
    else
      setActionError(
        result.ok
          ? "Verification documents returned an unexpected response."
          : formatError(result),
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
      `/profile/admin/profiles/${selected.id}/review`,
      {
        method: "POST",
        body: JSON.stringify(body),
      },
    );
    setSubmitting(false);
    if (!result.ok) {
      setActionError(formatError(result));
      return;
    }
    setNotice("Verification decision saved.");
    setSelected(null);
    setReason("");
    setReloadKey((key) => key + 1);
  };

  const openDocument = async (document: Document) => {
    const result = await apiFetch<{ url: string }>(
      `/profile/admin/verification-documents/${document.id}/download-url`,
    );
    if (!result.ok) {
      setActionError(formatError(result));
      return;
    }
    window.open(result.data.url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Verification"
        title="Provider verification"
        description="Review submitted provider profiles and private verification documents."
      />
      <form
        className="workspace-filters"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setReloadKey((key) => key + 1);
        }}
      >
        <label className="workspace-search">
          <span className="sr-only">Search providers</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, business, phone or email"
          />
        </label>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">All supported submitted states</option>
          <option value="submitted">Submitted</option>
          <option value="pending_review">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="request_changes">Changes requested</option>
          <option value="suspended">Suspended</option>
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
            <h2>Verification queue</h2>
            <p>{total} matching profiles</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading provider verification queue…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No provider profiles match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Provider</th>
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
                      <strong>
                        {item.businessName ||
                          item.displayName ||
                          item.fullName ||
                          "Provider"}
                      </strong>
                      <small>
                        {item.contactEmail || item.contactPhone || item.id}
                      </small>
                    </td>
                    <td>{item.profileCategory}</td>
                    <td>
                      <span className="workspace-status">
                        {item.verificationStatus.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      {item.submittedAt
                        ? new Date(item.submittedAt).toLocaleString()
                        : "Unavailable"}
                    </td>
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
        <section className="workspace-panel" aria-label="Provider review">
          <div className="workspace-panel-heading">
            <div>
              <h2>
                {selected.businessName ||
                  selected.displayName ||
                  selected.fullName ||
                  "Provider profile"}
              </h2>
              <p>
                {selected.profileCategory} · {selected.verificationStatus}
              </p>
            </div>
          </div>
          {actionError && <WorkspaceError message={actionError} />}
          <dl className="workspace-detail-grid">
            <div>
              <dt>Profile ID</dt>
              <dd>{selected.id}</dd>
            </div>
            <div>
              <dt>Organisation</dt>
              <dd>{selected.organisationId || "None"}</dd>
            </div>
            <div>
              <dt>Completion</dt>
              <dd>
                {typeof selected.completionPercentage === "number"
                  ? `${selected.completionPercentage}%`
                  : "Unavailable"}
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
              <option value="suspended">Suspend</option>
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
