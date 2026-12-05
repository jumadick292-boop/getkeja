"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type PropertyRow = {
  id: string;
  title: string;
  propertyType: string;
  status: string;
  address: string;
  city: string;
  county: string;
  organisationId?: string | null;
  unitCount: number;
  vacantUnits: number;
  occupiedUnits: number;
  listingCount: number;
};
type PropertyDetail = {
  property: Record<string, unknown>;
  units: Array<Record<string, unknown>>;
  listings: Array<Record<string, unknown>>;
  tenancies: Array<Record<string, unknown>>;
};
const PAGE_SIZE = 20;
const formatError = (result: { status?: number; message: string }) =>
  `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;

export default function RentalPropertiesPage() {
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("");
  const [statusInput, setStatusInput] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<PropertyRow[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<PropertyDetail | null>(null);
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
    void apiFetch<{ items: PropertyRow[]; total: number }>(
      `/rental-admin/properties?${query}`,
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
        setError("The rental property API returned an unexpected response.");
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
    const result = await apiFetch<PropertyDetail>(
      `/rental-admin/properties/${id}`,
    );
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
        title="Properties"
        description="Platform-wide property, inventory and availability oversight. This view does not alter landlord-owned records."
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
          aria-label="Search rental properties"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Search title, address or location"
        />
        <select
          aria-label="Filter rental properties by status"
          value={statusInput}
          onChange={(event) => setStatusInput(event.target.value)}
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="rented">Rented</option>
          <option value="under_maintenance">Under maintenance</option>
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
            <h2>Property directory</h2>
            <p>{total} matching properties</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading rental properties…" />
        ) : rows.length === 0 ? (
          <WorkspaceEmpty message="No rental properties match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Status</th>
                  <th>Inventory</th>
                  <th>Listings</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.title}</strong>
                      <small>
                        {row.city}, {row.county}
                      </small>
                    </td>
                    <td>
                      <span className="workspace-status">
                        {row.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      {row.unitCount} units · {row.vacantUnits} vacant ·{" "}
                      {row.occupiedUnits} occupied
                    </td>
                    <td>{row.listingCount}</td>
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
        <section className="workspace-panel" aria-label="Property detail">
          <div className="workspace-panel-heading">
            <div>
              <h2>{String(detail.property.title ?? "Property")}</h2>
              <p>{String(detail.property.address ?? "Address unavailable")}</p>
            </div>
            <button
              className="workspace-button workspace-button-secondary"
              type="button"
              onClick={() => setDetail(null)}
            >
              Close detail
            </button>
          </div>
          <h3>Units</h3>
          {detail.units.length ? (
            <ul>
              {detail.units.map((unit) => (
                <li key={String(unit.id)}>
                  {String(unit.unitNumber)} · {String(unit.status)} ·{" "}
                  {String(unit.unitType)}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No units are associated with this property." />
          )}
          <h3>Listings</h3>
          {detail.listings.length ? (
            <ul>
              {detail.listings.map((listing) => (
                <li key={String(listing.id)}>
                  {String(listing.title)} · {String(listing.status)}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No listings are associated with this property." />
          )}
          <h3>Tenancies</h3>
          {detail.tenancies.length ? (
            <ul>
              {detail.tenancies.map((tenancy) => (
                <li key={String(tenancy.id)}>
                  {String(tenancy.status)} · {String(tenancy.startDate)} to{" "}
                  {tenancy.endDate ? String(tenancy.endDate) : "open-ended"}
                </li>
              ))}
            </ul>
          ) : (
            <WorkspaceEmpty message="No tenancies are associated with this property." />
          )}
        </section>
      )}
    </>
  );
}
