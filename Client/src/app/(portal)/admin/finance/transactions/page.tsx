"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";

type Transaction = {
  id: string;
  transactionReference: string;
  provider: string;
  amount: string;
  currency: string;
  status: string;
  invoiceNumber?: string | null;
  propertyTitle?: string | null;
  tenantName?: string | null;
  createdAt: string;
};
type Page = { items: Transaction[]; total: number };

export default function FinanceTransactionsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [provider, setProvider] = useState("");
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "20", offset: String(offset) });
    if (search) q.set("search", search);
    if (status) q.set("status", status);
    if (provider) q.set("provider", provider);
    void apiFetch<Page>(`/admin/finance/transactions?${q}`).then((r) => {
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
  }, [search, status, provider, offset]);
  const open = async (id: string) => {
    const r = await apiFetch<{
      transaction: Record<string, unknown>;
      allocations: unknown[];
      receipts: unknown[];
      reversals: unknown[];
    }>(`/admin/finance/transactions/${id}`);
    if (r.ok) setDetail(r.data.transaction);
    else setError(`${r.status ? `HTTP ${r.status}: ` : ""}${r.message}`);
  };
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Transactions"
        description="Platform-wide payment attempts and confirmed transaction status. Provider callbacks and journal results are shown separately."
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
          placeholder="Reference, provider reference or invoice"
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
            "pending",
            "processing",
            "completed",
            "failed",
            "reversed",
            "refunded",
          ].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <select
          value={provider}
          onChange={(e) => {
            setProvider(e.target.value);
            setOffset(0);
          }}
        >
          <option value="">All providers</option>
          <option value="mpesa">M-Pesa Daraja</option>
          <option value="mpesa_paybill">M-Pesa Paybill</option>
          <option value="mpesa_till">M-Pesa Till</option>
          <option value="pesapal">Pesapal</option>
        </select>
        <button className="workspace-button workspace-button-primary">
          Apply
        </button>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Payment transactions</h2>
            <p>{page?.total ?? 0} matching records</p>
          </div>
        </div>
        {!page ? (
          <WorkspaceEmpty message="Loading transactions…" />
        ) : page.items.length === 0 ? (
          <WorkspaceEmpty message="No transactions match these filters." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Provider</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Context</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {page.items.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.transactionReference}</strong>
                      <small>{t.id}</small>
                    </td>
                    <td>{t.provider}</td>
                    <td>
                      {t.currency} {t.amount}
                    </td>
                    <td>
                      <span className="workspace-status">{t.status}</span>
                    </td>
                    <td>
                      {t.propertyTitle || "Unavailable"}
                      <small>{t.invoiceNumber || "No invoice"}</small>
                    </td>
                    <td>{new Date(t.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="workspace-inline-link workspace-link-button"
                        onClick={() => void open(t.id)}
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
        <section className="workspace-panel" aria-label="Transaction detail">
          <h2>
            Transaction {String(detail.transactionReference ?? detail.id)}
          </h2>
          <dl className="workspace-detail-grid">
            {Object.entries(detail)
              .filter(([key]) =>
                [
                  "provider",
                  "providerTransactionId",
                  "amount",
                  "currency",
                  "status",
                  "paymentDate",
                  "invoiceNumber",
                  "propertyTitle",
                  "tenantName",
                ].includes(key),
              )
              .map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value === null ? "Unavailable" : String(value)}</dd>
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
