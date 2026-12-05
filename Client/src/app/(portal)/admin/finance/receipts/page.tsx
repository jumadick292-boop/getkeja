"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
type Receipt = {
  id: string;
  receiptNumber: string;
  status: string;
  amount: string;
  currency: string;
  paymentDate: string;
  invoiceNumber?: string;
};
type Page = { items: Receipt[]; total: number };
export default function FinanceReceiptsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "20", offset: String(offset) });
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    void apiFetch<Page>(`/admin/finance/receipts?${q}`).then((r) => {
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
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Receipts"
        description="Immutable receipt records. No receipt generation or financial mutation is performed here."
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
          placeholder="Receipt reference"
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setOffset(0);
          }}
        >
          <option value="">All statuses</option>
          <option value="issued">Issued</option>
          <option value="superseded">Superseded</option>
          <option value="void">Void</option>
        </select>
        <button className="workspace-button workspace-button-primary">
          Apply
        </button>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Receipt directory</h2>
            <p>{page?.total ?? 0} receipts</p>
          </div>
        </div>
        {!page ? (
          <WorkspaceEmpty message="Loading receipts…" />
        ) : page.items.length === 0 ? (
          <WorkspaceEmpty message="No receipts match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Invoice</th>
                  <th>Payment date</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.receiptNumber}</strong>
                      <small>{r.id}</small>
                    </td>
                    <td>
                      {r.currency} {r.amount}
                    </td>
                    <td>
                      <span className="workspace-status">{r.status}</span>
                    </td>
                    <td>{r.invoiceNumber || "Unavailable"}</td>
                    <td>
                      {r.paymentDate
                        ? new Date(r.paymentDate).toLocaleString()
                        : "Unavailable"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
