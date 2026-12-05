"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Application = {
  id: string;
  propertyId: string;
  unitId?: string | null;
  studentRoomId?: string | null;
  studentBedId?: string | null;
  studentRoomNumber?: string | null;
  studentBedLabel?: string | null;
  applicantName: string;
  applicantEmail: string;
  status: string;
  propertyTitle: string;
  unitStatus?: string | null;
  createdAt: string;
  tenancyId?: string | null;
};
type Detail = {
  application: Record<string, unknown>;
  history: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown>>;
};
const PAGE_SIZE = 20;
const formatError = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function RentalApplicationsPage() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Application[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
    });
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    void apiFetch<{ items: Application[]; total: number }>(
      `/rental-admin/applications?${query}`,
    ).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setRows([]);
        setTotal(0);
        setError(formatError(result));
        setLoading(false);
        return;
      }
      if (
        !Array.isArray(result.data.items) ||
        typeof result.data.total !== "number"
      ) {
        setRows([]);
        setTotal(0);
        setError("The rental application API returned an unexpected response.");
        setLoading(false);
        return;
      }
      setRows(result.data.items);
      setTotal(result.data.total);
      setError("");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [offset, search, status]);

  const openDetail = async (id: string) => {
    setError("");
    setDetail(null);
    setDetailLoadingId(id);
    const result = await apiFetch<Detail>(`/rental-admin/applications/${id}`);
    setDetailLoadingId(null);
    if (!result.ok) {
      setError(formatError(result));
      return;
    }
    setDetail(result.data);
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Rental operations"
        title="Applications"
        description="Investigate platform rental applications and lifecycle history. Approval and rejection remain landlord-manager operations."
      />
      <form
        className="workspace-filters"
        onSubmit={(event) => {
          event.preventDefault();
          const nextSearch = searchInput.trim();
          if (nextSearch !== search || statusInput !== status || offset !== 0) {
            setLoading(true);
          }
          setSearch(nextSearch);
          setStatus(statusInput);
          setOffset(0);
          setDetail(null);
        }}
      >
        <input
          type="search"
          aria-label="Search rental applications"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search applicant or property"
        />
        <select
          aria-label="Filter rental applications by status"
          value={statusInput}
          onChange={(event) => setStatusInput(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="under_review">Under review</option>
          <option value="information_requested">Information requested</option>
          <option value="resubmitted">Resubmitted</option>
          <option value="shortlisted">Shortlisted</option>
          <option value="proposal_sent">Proposal sent</option>
          <option value="negotiation">Negotiation</option>
          <option value="pending_documents">Pending documents</option>
          <option value="pending_payment">Pending payment</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="withdrawn">Withdrawn</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button
          className="workspace-button workspace-button-primary"
          type="submit"
        >
          Search
        </button>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Application directory</h2>
            <p>{total} matching applications</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading rental applications…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No rental applications match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Property</th>
                  <th>Selected inventory</th>
                  <th>Status</th>
                  <th>Unit status</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.applicantName}</strong>
                      <small>{row.applicantEmail}</small>
                    </td>
                    <td>{row.propertyTitle}</td>
                    <td>
                      {row.studentBedId
                        ? `Bed ${row.studentBedLabel || row.studentBedId}`
                        : row.studentRoomId
                          ? `Room ${row.studentRoomNumber || row.studentRoomId}`
                          : "RMS unit"}
                    </td>
                    <td>
                      <span className="workspace-status">
                        {row.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{row.unitStatus || "No unit linked"}</td>
                    <td>{new Date(row.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="workspace-inline-link workspace-link-button"
                        disabled={detailLoadingId !== null}
                        type="button"
                        onClick={() => void openDetail(row.id)}
                      >
                        {detailLoadingId === row.id
                          ? "Loading detail…"
                          : "Open detail"}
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
            onClick={() => {
              setLoading(true);
              setOffset((value) => Math.max(0, value - PAGE_SIZE));
            }}
          >
            Previous
          </button>
          <span>Page {Math.floor(offset / PAGE_SIZE) + 1}</span>
          <button
            className="workspace-button workspace-button-secondary"
            disabled={offset + PAGE_SIZE >= total}
            onClick={() => {
              setLoading(true);
              setOffset((value) => value + PAGE_SIZE);
            }}
          >
            Next
          </button>
        </div>
      </section>
      {detail && (
        <section className="workspace-panel" aria-label="Application detail">
          <div className="workspace-panel-heading">
            <div>
              <h2>
                {String(detail.application.applicantName ?? "Application")}
              </h2>
              <p>
                {String(detail.application.status)} ·{" "}
                {String(
                  detail.application.propertyTitle ?? "Property unavailable",
                )}
              </p>
            </div>
            <button
              className="workspace-button workspace-button-secondary"
              type="button"
              onClick={() => setDetail(null)}
            >
              Close detail
            </button>
          </div>
          <dl className="workspace-detail-grid">
            <div>
              <dt>Application ID</dt>
              <dd>{String(detail.application.id)}</dd>
            </div>
            <div>
              <dt>Selected inventory</dt>
              <dd>
                {detail.application.studentBedId
                  ? `Bed ${String(detail.application.studentBedLabel || detail.application.studentBedId)}`
                  : detail.application.studentRoomId
                    ? `Room ${String(detail.application.studentRoomNumber || detail.application.studentRoomId)}`
                    : "RMS unit"}
              </dd>
            </div>
            <div>
              <dt>Unit status</dt>
              <dd>
                {String(detail.application.unitStatus ?? "No unit linked")}
              </dd>
            </div>
            <div>
              <dt>Tenancy</dt>
              <dd>
                {detail.application.tenancyId
                  ? String(detail.application.tenancyId)
                  : "Not created"}
              </dd>
            </div>
          </dl>
          <h3>Lifecycle history</h3>
          {detail.history.length ? (
            <ul>
              {detail.history.map((item) => (
                <li key={String(item.id)}>
                  {String(item.previousStatus ?? "new")} →{" "}
                  {String(item.newStatus)} ·{" "}
                  {String(item.changeReason ?? "No reason")}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No application history." />
          )}
          <h3>Applicant-visible notes</h3>
          {detail.notes.length ? (
            <ul>
              {detail.notes.map((item) => (
                <li key={String(item.id)}>{String(item.note)}</li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No applicant-visible notes." />
          )}
        </section>
      )}
    </>
  );
}
