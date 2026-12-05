"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
type Deposit = {
  id: string;
  tenantName?: string;
  propertyTitle?: string;
  expectedAmount: string;
  receivedAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
  settlementStatus?: string;
};
export default function FinanceDepositsPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<{ items: Deposit[]; total: number } | null>(
    null,
  );
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "20", offset: "0" });
    if (search) q.set("search", search);
    void apiFetch<{ items: Deposit[]; total: number }>(
      `/admin/finance/deposits?${q}`,
    ).then((r) => {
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
  }, [search]);
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Deposits"
        description="Read-only deposit obligations and settlement status. No deductions, refunds or settlements can be initiated here."
      />
      <form className="workspace-filters" onSubmit={(e) => e.preventDefault()}>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tenant or property"
        />
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Deposit obligations</h2>
            <p>{page?.total ?? 0} records</p>
          </div>
        </div>
        {!page ? (
          <WorkspaceEmpty message="Loading deposits…" />
        ) : page.items.length === 0 ? (
          <WorkspaceEmpty message="No deposit obligations." />
        ) : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Property</th>
                  <th>Expected</th>
                  <th>Received</th>
                  <th>Outstanding</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((d) => (
                  <tr key={d.id}>
                    <td>{d.tenantName || "Unavailable"}</td>
                    <td>{d.propertyTitle || "Unavailable"}</td>
                    <td>
                      {d.currency} {d.expectedAmount}
                    </td>
                    <td>
                      {d.currency} {d.receivedAmount}
                    </td>
                    <td>
                      {d.currency} {d.outstandingAmount}
                    </td>
                    <td>
                      <span className="workspace-status">{d.status}</span>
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
