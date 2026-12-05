"use client";

import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

type Overview = {
  confirmedAmount: string;
  confirmedCount: number;
  pendingCount: number;
  failedCount: number;
  outstandingInvoiceAmount: string;
  outstandingInvoiceCount: number;
  unmatchedPaymentCount: number;
  openReconciliationExceptionCount: number;
  depositObligationAmount: string;
};

export default function FinanceOverviewPage() {
  const { user } = useAuth();
  const permitted =
    user?.permissions?.includes("finance.overview.view") ?? false;
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!permitted) return;
    let active = true;
    void apiFetch<Overview>("/admin/finance/overview").then((result) => {
      if (!active) return;
      if (!result.ok) {
        setError(
          `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
        );
        setLoading(false);
        return;
      }
      setOverview(result.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [permitted]);

  if (!permitted)
    return (
      <>
        <WorkspaceHeading
          eyebrow="Finance"
          title="Finance overview"
          description="Platform financial overview."
        />
        <WorkspaceError message="This finance overview requires finance.overview.view." />
      </>
    );

  const metrics = overview
    ? [
        [
          "Confirmed payments",
          `${overview.confirmedAmount} KES`,
          `${overview.confirmedCount} transactions`,
        ],
        [
          "Pending payments",
          String(overview.pendingCount),
          "Payment attempts, not confirmed revenue",
        ],
        [
          "Failed payments",
          String(overview.failedCount),
          "Not included in confirmed totals",
        ],
        [
          "Outstanding invoices",
          `${overview.outstandingInvoiceAmount} KES`,
          `${overview.outstandingInvoiceCount} invoices`,
        ],
        [
          "Unmatched payments",
          String(overview.unmatchedPaymentCount),
          "Evidence not treated as confirmed revenue",
        ],
        [
          "Open reconciliation exceptions",
          String(overview.openReconciliationExceptionCount),
          "Imported evidence and internal discrepancies",
        ],
        [
          "Deposit obligations",
          `${overview.depositObligationAmount} KES`,
          "Deposits are liabilities, not platform revenue",
        ],
      ]
    : [];

  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Finance overview"
        description="Evidence-backed platform financial metrics. Confirmed payment totals exclude unmatched evidence and deposit balances."
      />
      {error && <WorkspaceError message={error} />}
      {loading ? (
        <WorkspaceEmpty message="Loading finance overview…" />
      ) : overview ? (
        <section className="workspace-grid" aria-label="Financial metrics">
          {metrics.map(([label, value, detail]) => (
            <article className="workspace-panel" key={label}>
              <p className="workspace-nav-label">{label}</p>
              <strong className="workspace-metric-value">{value}</strong>
              <small>{detail}</small>
            </article>
          ))}
        </section>
      ) : (
        <WorkspaceEmpty message="No reliable finance overview data was returned." />
      )}
    </>
  );
}
