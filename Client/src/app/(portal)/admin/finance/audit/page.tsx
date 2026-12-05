"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
export default function FinanceAuditPage() {
  const [type, setType] = useState("");
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams({ limit: "50", offset: "0" });
    if (type) q.set("type", type);
    void apiFetch<{ items: Array<Record<string, unknown>> }>(
      `/admin/finance/audit?${q}`,
    ).then((r) => {
      if (!active) return;
      if (!r.ok) {
        setError(`${r.status ? `HTTP ${r.status}: ` : ""}${r.message}`);
        setItems([]);
        return;
      }
      setItems(r.data.items);
      setError("");
    });
    return () => {
      active = false;
    };
  }, [type]);
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Financial audit"
        description="Read-only callback, journal, allocation, receipt, reconciliation and deposit history."
      />
      <form className="workspace-filters" onSubmit={(e) => e.preventDefault()}>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Select audit source</option>
          <option value="callbacks">Payment callbacks</option>
          <option value="journals">Journal entries</option>
          <option value="allocations">Payment allocations</option>
          <option value="receipts">Receipt changes</option>
          <option value="reconciliation">Reconciliation actions</option>
          <option value="deposits">Deposit workflow</option>
        </select>
      </form>
      {error && <WorkspaceError message={error} />}
      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Audit records</h2>
            <p>Historical records are read-only</p>
          </div>
        </div>
        {items.length === 0 ? (
          <WorkspaceEmpty message="Choose an audit source or no matching records are available." />
        ) : (
          <ul>
            {items.map((item, i) => (
              <li key={String(item.id ?? i)}>
                {Object.entries(item)
                  .filter(
                    ([k]) =>
                      !["lines", "details", "payload", "raw"].includes(k),
                  )
                  .map(([k, v]) => (
                    <span key={k}>
                      <strong>{k}: </strong>
                      {v === null ? "Unavailable" : String(v)}{" "}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
