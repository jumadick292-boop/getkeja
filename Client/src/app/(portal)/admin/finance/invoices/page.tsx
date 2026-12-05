"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
type Invoice = {
  id: string;
  invoiceNumber: string;
  propertyTitle?: string;
  tenantName?: string;
  status: string;
  currency: string;
  totalAmount: string;
  amountPaid: string;
  amountOutstanding: string;
  dueDate: string;
};
type Page = { items: Invoice[]; total: number };
export default function FinanceInvoicesPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "20", offset: String(offset) });
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    void apiFetch<Page>(`/admin/finance/invoices?${q}`).then((r) => {
      if (!active) return;
      if (!r.ok) {
        setError(`${r.status ? `HTTP ${r.status}: ` : ""}${r.message}`);
        setPage(null);
        return;
      }
      setPage(r.data);
      setError("");
    });
    return () => {
      active = false;
    };
  }, [search, status, offset]);
  const open = async (id: string) => {
    const r = await apiFetch<{
      invoice: Record<string, unknown>;
      authoritativeAllocatedAmount: string;
    }>(`/admin/finance/invoices/${id}`);
    if (r.ok)
      setDetail({
        ...r.data.invoice,
        authoritativeAllocatedAmount: r.data.authoritativeAllocatedAmount,
      });
    else setError(`${r.status ? `HTTP ${r.status}: ` : ""}${r.message}`);
  };
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Invoices"
        description="Read-only platform invoices. Stored balances are projections; active payment allocations are the authoritative applied amount."
      />
      <form
        className="workspace-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setOffset(0);
        }}
      >
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Invoice reference"
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setOffset(0);
          }}
        >
          <option value="">All statuses</option>
          {[
            "draft",
            "issued",
            "sent",
            "paid",
            "partially_paid",
            "overdue",
            "cancelled",
            "refunded",
            "void",
          ].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <button className="workspace-button workspace-button-primary">
          Apply
        </button>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Invoice directory</h2>
            <p>{page?.total ?? 0} matching invoices</p>
          </div>
        </div>
        {!page ? (
          <WorkspaceEmpty message="Loading invoices…" />
        ) : page.items.length === 0 ? (
          <WorkspaceEmpty message="No invoices match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Property</th>
                  <th>Payer</th>
                  <th>Amounts</th>
                  <th>Status</th>
                  <th>Due</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {page.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.invoiceNumber}</strong>
                      <small>{i.id}</small>
                    </td>
                    <td>{i.propertyTitle || "Unavailable"}</td>
                    <td>{i.tenantName || "Unavailable"}</td>
                    <td>
                      {i.currency} {i.totalAmount}
                      <small>
                        Paid {i.amountPaid} · Outstanding {i.amountOutstanding}
                      </small>
                    </td>
                    <td>
                      <span className="workspace-status">{i.status}</span>
                    </td>
                    <td>{i.dueDate}</td>
                    <td>
                      <button
                        className="workspace-inline-link workspace-link-button"
                        onClick={() => void open(i.id)}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {detail && (
        <section className="workspace-panel" aria-label="Invoice detail">
          <h2>{String(detail.invoiceNumber)}</h2>
          <dl className="workspace-detail-grid">
            {[
              "status",
              "currency",
              "totalAmount",
              "amountPaid",
              "amountOutstanding",
              "authoritativeAllocatedAmount",
              "dueDate",
            ].map((k) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  {detail[k] === null || detail[k] === undefined
                    ? "Unavailable"
                    : String(detail[k])}
                </dd>
              </div>
            ))}
          </dl>
          <button
            className="workspace-button workspace-button-secondary"
            onClick={() => setDetail(null)}
          >
            Close
          </button>
        </section>
      )}
    </>
  );
}
