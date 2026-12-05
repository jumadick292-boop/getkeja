"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Listing = {
  id: string;
  propertyId: string;
  unitId?: string | null;
  title: string;
  status: string;
  propertyTitle: string;
  city?: string;
  county?: string;
  unitStatus?: string | null;
  rentAmount?: number | null;
  publishedAt?: string | null;
  updatedAt: string;
};
type Detail = {
  listing: Record<string, unknown>;
  history: Array<Record<string, unknown>>;
  moderation: Array<Record<string, unknown>>;
};
const PAGE_SIZE = 20;
const formatError = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function RentalListingsPage() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<Listing[]>([]);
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
    void apiFetch<{ items: Listing[]; total: number }>(
      `/rental-admin/listings?${query}`,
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
        setError("The rental listing API returned an unexpected response.");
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
    const result = await apiFetch<Detail>(`/rental-admin/listings/${id}`);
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
        title="Listings"
        description="Read-only listing, availability and moderation oversight. Listing decisions remain in the Moderator workflow."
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
          aria-label="Search rental listings"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search listing or property"
        />
        <select
          aria-label="Filter rental listings by status"
          value={statusInput}
          onChange={(event) => setStatusInput(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_review">Pending review</option>
          <option value="published">Published</option>
          <option value="paused">Paused</option>
          <option value="withdrawn">Withdrawn</option>
          <option value="rejected">Rejected</option>
          <option value="archived">Archived</option>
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
            <h2>Listing directory</h2>
            <p>{total} matching listings</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading rental listings…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No rental listings match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Listing</th>
                  <th>Property</th>
                  <th>Status</th>
                  <th>Unit availability</th>
                  <th>Published</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.title}</strong>
                      <small>{row.id}</small>
                    </td>
                    <td>
                      {row.propertyTitle}
                      <small>
                        {[row.city, row.county].filter(Boolean).join(", ")}
                      </small>
                    </td>
                    <td>
                      <span className="workspace-status">
                        {row.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{row.unitStatus || "No unit linked"}</td>
                    <td>
                      {row.publishedAt
                        ? new Date(row.publishedAt).toLocaleString()
                        : "Not published"}
                    </td>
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
        <section className="workspace-panel" aria-label="Listing detail">
          <div className="workspace-panel-heading">
            <div>
              <h2>{String(detail.listing.title ?? "Listing")}</h2>
              <p>
                {String(detail.listing.status)} · Unit{" "}
                {String(detail.listing.unitStatus ?? "not linked")}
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
          <h3>Status history</h3>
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
            <WorkspaceEmpty message="No listing status history." />
          )}
          <h3>Moderation history</h3>
          {detail.moderation.length ? (
            <ul>
              {detail.moderation.map((item) => (
                <li key={String(item.id)}>
                  {String(item.decision)} · {String(item.reason ?? "No reason")}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No moderation decisions." />
          )}
        </section>
      )}
    </>
  );
}
