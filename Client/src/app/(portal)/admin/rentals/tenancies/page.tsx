"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Tenancy = {
  id: string;
  propertyId: string;
  unitId: string;
  status: string;
  startDate: string;
  endDate?: string | null;
  rentAmount: number;
  propertyTitle: string;
  unitNumber: string;
  unitStatus: string;
};
type Detail = {
  tenancy: Record<string, unknown>;
  history: Array<Record<string, unknown>>;
  participants: Array<Record<string, unknown>>;
};
const PAGE_SIZE = 20;
const formatError = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function RentalTenanciesPage() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Tenancy[]>([]);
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
    void apiFetch<{ items: Tenancy[]; total: number }>(
      `/rental-admin/tenancies?${query}`,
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
        setError("The tenancy API returned an unexpected response.");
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
    const result = await apiFetch<Detail>(`/rental-admin/tenancies/${id}`);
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
        title="Tenancies"
        description="Read-only platform tenancy and occupancy oversight. This workspace does not create or terminate tenancies."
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
          aria-label="Search tenancies"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search property or unit"
        />
        <select
          aria-label="Filter tenancies by status"
          value={statusInput}
          onChange={(event) => setStatusInput(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_approval">Pending approval</option>
          <option value="active">Active</option>
          <option value="terminated">Terminated</option>
          <option value="expired">Expired</option>
          <option value="cancelled">Cancelled</option>
          <option value="disputed">Disputed</option>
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
            <h2>Tenancy directory</h2>
            <p>{total} matching tenancies</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading tenancies…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No tenancies match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Property and unit</th>
                  <th>Status</th>
                  <th>Dates</th>
                  <th>Occupancy</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.propertyTitle}</strong>
                      <small>Unit {row.unitNumber}</small>
                    </td>
                    <td>
                      <span className="workspace-status">
                        {row.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      {row.startDate} to {row.endDate || "open-ended"}
                    </td>
                    <td>{row.unitStatus}</td>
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
        <section className="workspace-panel" aria-label="Tenancy detail">
          <div className="workspace-panel-heading">
            <div>
              <h2>{String(detail.tenancy.propertyTitle ?? "Tenancy")}</h2>
              <p>
                Unit {String(detail.tenancy.unitNumber ?? "")} ·{" "}
                {String(detail.tenancy.status)}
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
            <WorkspaceEmpty message="No tenancy history." />
          )}
          <h3>Participants</h3>
          {detail.participants.length ? (
            <ul>
              {detail.participants.map((item) => (
                <li key={String(item.id)}>
                  {item.fullName
                    ? String(item.fullName)
                    : item.userId
                      ? String(item.userId)
                      : "Participant"}{" "}
                  · {String(item.role)} · {String(item.status)}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No tenancy participants." />
          )}
        </section>
      )}
    </>
  );
}
