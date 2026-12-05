"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiDownload, apiFetch } from "@/lib/api/client";

type ExportReport = {
  id: string;
  label: string;
  description: string;
  filters: string[];
  columns: Array<{ key: string; header: string }>;
};

type ExportHistoryEntry = {
  id: string;
  report: string;
  format: string;
  status: string;
  rowCount?: number;
  requestedAt: string;
  requestedBy?: string | null;
  downloadAvailable: boolean;
  expiresAt: string | null;
};

const statusChoices: Record<string, string[]> = {
  users: [
    "pending_verification",
    "active",
    "suspended",
    "locked",
    "deactivated",
    "deleted",
  ],
  "provider-verifications": [
    "submitted",
    "pending_review",
    "approved",
    "rejected",
    "request_changes",
    "suspended",
    "incomplete",
  ],
  properties: ["draft", "published", "rented", "under_maintenance", "archived"],
  listings: [
    "draft",
    "published",
    "paused",
    "withdrawn",
    "archived",
    "pending_review",
    "rejected",
  ],
  applications: [
    "draft",
    "submitted",
    "under_review",
    "information_requested",
    "resubmitted",
    "shortlisted",
    "proposal_sent",
    "negotiation",
    "approved",
    "rejected",
    "withdrawn",
    "expired",
    "cancelled",
    "pending_documents",
    "pending_payment",
  ],
  tenancies: [
    "draft",
    "pending_approval",
    "active",
    "terminated",
    "expired",
    "cancelled",
    "disputed",
  ],
  transactions: [
    "pending",
    "processing",
    "completed",
    "failed",
    "reversed",
    "refunded",
  ],
  invoices: [
    "draft",
    "issued",
    "sent",
    "paid",
    "partially_paid",
    "overdue",
    "cancelled",
    "refunded",
    "void",
  ],
  receipts: ["issued", "superseded", "void"],
  deposits: [
    "expected",
    "partially_received",
    "received",
    "refunded",
    "partially_refunded",
    "forfeited",
    "transferred",
  ],
};

const filterLabels: Record<string, string> = {
  search: "Search",
  status: "Status",
  provider: "Payment provider",
  propertyId: "Property ID",
  propertyType: "Property type",
  city: "City",
  county: "County",
  type: "Audit record type",
  fromDate: "From date",
  toDate: "To date",
};

const defaultStart = () => {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return date.toISOString().slice(0, 10);
};
const today = () => new Date().toISOString().slice(0, 10);

function readError(result: { status?: number; message: string }) {
  return `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`;
}

export default function AdminExportsPage() {
  const [reports, setReports] = useState<ExportReport[]>([]);
  const [history, setHistory] = useState<ExportHistoryEntry[]>([]);
  const [selectedReportId, setSelectedReportId] = useState("");
  const [format, setFormat] = useState<"csv" | "xlsx" | "pdf">("csv");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedReportId) ?? null,
    [reports, selectedReportId],
  );
  const rangeRequired = [
    "user-growth",
    "marketplace-activity",
    "financial-trends",
  ].includes(selectedReportId);

  const loadHistory = useCallback(async () => {
    const result = await apiFetch<ExportHistoryEntry[]>(
      "/auth/admin/exports/history?limit=30",
    );
    if (result.ok) {
      setHistory(result.data);
      setHistoryError("");
    } else {
      setHistoryError(readError(result));
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiFetch<ExportReport[]>("/auth/admin/exports/reports"),
      apiFetch<ExportHistoryEntry[]>("/auth/admin/exports/history?limit=30"),
    ]).then(([reportResult, historyResult]) => {
      if (!active) return;
      if (!reportResult.ok) {
        setError(readError(reportResult));
      } else {
        setReports(reportResult.data);
        const query = new URLSearchParams(window.location.search);
        const requestedReport = query.get("report");
        const firstReport =
          reportResult.data.find((report) => report.id === requestedReport) ??
          reportResult.data[0];
        if (firstReport) {
          setSelectedReportId(firstReport.id);
          setSelectedColumns(firstReport.columns.map((column) => column.key));
          const initialFilters: Record<string, string> = {};
          for (const key of firstReport.filters) {
            const value = query.get(key);
            if (value) initialFilters[key] = value;
          }
          if (
            firstReport.filters.includes("fromDate") &&
            !initialFilters.fromDate
          ) {
            initialFilters.fromDate = defaultStart();
          }
          if (
            firstReport.filters.includes("toDate") &&
            !initialFilters.toDate
          ) {
            initialFilters.toDate = today();
          }
          if (firstReport.id === "financial-audit" && !initialFilters.type) {
            initialFilters.type = "callbacks";
          }
          setFilters(initialFilters);
        }
      }
      if (historyResult.ok) {
        setHistory(historyResult.data);
      } else {
        setHistoryError(readError(historyResult));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectReport = (id: string) => {
    const report = reports.find((entry) => entry.id === id);
    setSelectedReportId(id);
    const nextFilters: Record<string, string> = {};
    if (report?.filters.includes("fromDate")) {
      nextFilters.fromDate = defaultStart();
      nextFilters.toDate = today();
    }
    if (id === "financial-audit") nextFilters.type = "callbacks";
    setFilters(nextFilters);
    setSelectedColumns(report?.columns.map((column) => column.key) ?? []);
    setError("");
    setNotice("");
  };

  const updateFilter = (key: string, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };

  const submitExport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedReport) return;
    if (selectedColumns.length === 0) {
      setError("Select at least one column.");
      return;
    }
    if (rangeRequired && (!filters.fromDate || !filters.toDate)) {
      setError("Select both dates for this report.");
      return;
    }

    setExporting(true);
    setError("");
    setNotice("");
    const result = await apiDownload("/auth/admin/exports", {
      method: "POST",
      body: JSON.stringify({
        report: selectedReport.id,
        format,
        filters: Object.fromEntries(
          Object.entries(filters).filter(([, value]) => value.trim() !== ""),
        ),
        columns: selectedColumns,
      }),
    });
    if (!result.ok) {
      setError(readError(result));
      setExporting(false);
      return;
    }

    const url = URL.createObjectURL(result.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setNotice(
      `${selectedReport.label} downloaded (${result.blob.size.toLocaleString()} bytes).`,
    );
    setExporting(false);
    await loadHistory();
  };

  return (
    <>
      <WorkspaceHeading
        eyebrow="Reporting"
        title="Data exports"
        description="Export permitted platform records as CSV, Excel or PDF. The file is generated for this request and is not retained on the server."
      />
      {error && <WorkspaceError message={error} />}
      {notice && (
        <p className="workspace-success" role="status">
          {notice}
        </p>
      )}

      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Create an export</h2>
            <p>Only reports allowed by your assigned permissions are listed.</p>
          </div>
        </div>
        {loading ? (
          <WorkspaceEmpty message="Loading permitted reports…" />
        ) : reports.length === 0 ? (
          <WorkspaceEmpty message="No exportable reports are available for your permissions." />
        ) : (
          <form className="workspace-export-form" onSubmit={submitExport}>
            <label>
              Report
              <select
                value={selectedReportId}
                onChange={(event) => selectReport(event.target.value)}
              >
                {reports.map((report) => (
                  <option value={report.id} key={report.id}>
                    {report.label}
                  </option>
                ))}
              </select>
            </label>
            {selectedReport && <p>{selectedReport.description}</p>}

            <div className="workspace-filters">
              {selectedReport?.filters.map((key) => (
                <label key={key}>
                  {filterLabels[key] ?? key}
                  {key === "status" && statusChoices[selectedReport.id] ? (
                    <select
                      value={filters[key] ?? ""}
                      onChange={(event) =>
                        updateFilter(key, event.target.value)
                      }
                    >
                      <option value="">All statuses</option>
                      {statusChoices[selectedReport.id]?.map((value) => (
                        <option value={value} key={value}>
                          {value.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  ) : key === "type" ? (
                    <select
                      value={filters[key] ?? ""}
                      onChange={(event) =>
                        updateFilter(key, event.target.value)
                      }
                      required={selectedReport.id === "financial-audit"}
                    >
                      {[
                        "callbacks",
                        "journals",
                        "allocations",
                        "receipts",
                        "reconciliation",
                        "deposits",
                      ].map((value) => (
                        <option value={value} key={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={
                        key === "fromDate" || key === "toDate" ? "date" : "text"
                      }
                      value={filters[key] ?? ""}
                      onChange={(event) =>
                        updateFilter(key, event.target.value)
                      }
                      required={
                        rangeRequired &&
                        (key === "fromDate" || key === "toDate")
                      }
                    />
                  )}
                </label>
              ))}
            </div>

            <fieldset className="workspace-export-columns">
              <legend>Columns to include</legend>
              <div>
                {selectedReport?.columns.map((column) => (
                  <label key={column.key}>
                    <input
                      type="checkbox"
                      checked={selectedColumns.includes(column.key)}
                      onChange={(event) =>
                        setSelectedColumns((current) =>
                          event.target.checked
                            ? [...current, column.key]
                            : current.filter((key) => key !== column.key),
                        )
                      }
                    />
                    {column.header}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="workspace-export-actions">
              <label>
                Format
                <select
                  value={format}
                  onChange={(event) =>
                    setFormat(event.target.value as "csv" | "xlsx" | "pdf")
                  }
                >
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel (XLSX)</option>
                  <option value="pdf">PDF</option>
                </select>
              </label>
              <button
                className="workspace-button workspace-button-primary"
                disabled={exporting || !selectedReport}
              >
                {exporting ? "Generating…" : "Generate and download"}
              </button>
            </div>
            <p className="workspace-export-note">
              Exports are limited to 5,000 rows per request. Sensitive
              credentials and report content are never stored in export history.
            </p>
          </form>
        )}
      </section>

      <section className="workspace-panel">
        <div className="workspace-panel-heading">
          <div>
            <h2>Recent export activity</h2>
            <p>Audit entries visible within your current report permissions.</p>
          </div>
        </div>
        {historyError && (
          <WorkspaceError
            message={`Export history could not be loaded: ${historyError}`}
          />
        )}
        {history.length === 0 && !historyError ? (
          <WorkspaceEmpty message="No export activity is available yet." />
        ) : history.length > 0 ? (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Format</th>
                  <th>Requested by</th>
                  <th>Requested at</th>
                  <th>Rows</th>
                  <th>Status</th>
                  <th>Download</th>
                </tr>
              </thead>
              <tbody>
                {history.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      {reports.find((report) => report.id === entry.report)
                        ?.label ?? entry.report}
                    </td>
                    <td>{entry.format.toUpperCase()}</td>
                    <td>{entry.requestedBy ?? "You"}</td>
                    <td>{new Date(entry.requestedAt).toLocaleString()}</td>
                    <td>{entry.rowCount ?? "—"}</td>
                    <td>
                      <span className="workspace-status">{entry.status}</span>
                    </td>
                    <td>
                      {entry.downloadAvailable && entry.expiresAt
                        ? `Available until ${new Date(entry.expiresAt).toLocaleString()}`
                        : "Not retained"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </>
  );
}
