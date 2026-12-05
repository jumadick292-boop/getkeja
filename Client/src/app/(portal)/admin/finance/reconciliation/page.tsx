"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
type Batch = {
  id: string;
  source: string;
  provider: string;
  status: string;
  totalRecords: number;
  matchedRecords: number;
  unmatchedRecords: number;
  exceptionRecords: number;
  createdAt: string;
};
export default function FinanceReconciliationPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState<{ items: Batch[]; total: number } | null>(
    null,
  );
  const [exceptions, setExceptions] = useState<{
    items: Array<Record<string, unknown>>;
    total: number;
  } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "20", offset: "0" });
    if (status) q.set("status", status);
    void Promise.all([
      apiFetch<{ items: Batch[]; total: number }>(
        `/admin/finance/reconciliation/batches?${q}`,
      ),
      apiFetch<{ items: Array<Record<string, unknown>>; total: number }>(
        "/admin/finance/reconciliation/exceptions?limit=20&offset=0",
      ),
    ]).then(([b, e]) => {
      if (!active) return;
      if (!b.ok) {
        setError(`${b.status ? `HTTP ${b.status}: ` : ""}${b.message}`);
        return;
      }
      if (!e.ok) {
        setError(`${e.status ? `HTTP ${e.status}: ` : ""}${e.message}`);
        return;
      }
      setPage(b.data);
      setExceptions(e.data);
    });
    return () => {
      active = false;
    };
  }, [status]);
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Reconciliation"
        description="Imported provider evidence is visible for investigation only. It is not settlement proof and no reconciliation mutation is exposed here."
      />
      <form className="workspace-filters" onSubmit={(e) => e.preventDefault()}>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All batch statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
        </select>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Batches</h2>
            <p>{page?.total ?? 0} batches</p>
          </div>
        </div>
        {!page ? (
          <WorkspaceEmpty message="Loading reconciliation batches…" />
        ) : page.items.length === 0 ? (
          <WorkspaceEmpty message="No reconciliation batches." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Provider</th>
                  <th>Status</th>
                  <th>Evidence</th>
                  <th>Exceptions</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.id}</strong>
                      <small>{b.source}</small>
                    </td>
                    <td>{b.provider}</td>
                    <td>
                      <span className="workspace-status">{b.status}</span>
                    </td>
                    <td>
                      {b.matchedRecords} matched · {b.unmatchedRecords}{" "}
                      unmatched
                    </td>
                    <td>{b.exceptionRecords}</td>
                    <td>{new Date(b.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Open reconciliation exceptions</h2>
            <p>{exceptions?.total ?? 0} exception records</p>
          </div>
        </div>
        {!exceptions ? (
          <WorkspaceEmpty message="Loading exceptions…" />
        ) : exceptions.items.length === 0 ? (
          <WorkspaceEmpty message="No reconciliation exceptions." />
        ) : (
          <ul>
            {exceptions.items.map((e) => (
              <li key={String(e.id)}>
                <strong>{String(e.type)}</strong> · {String(e.status)} ·{" "}
                {String(e.reason || "No reason")}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
