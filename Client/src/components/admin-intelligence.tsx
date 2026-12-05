"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CircleDollarSign,
  Clock3,
  Users,
} from "lucide-react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

type Point = {
  date: string;
  registrations: number;
  listings: number;
  providers: number;
  enquiries: number;
  rentalApplications: number;
  serviceRequests: number;
};

type Breakdown = { status: string; count: number };
type CategoryBreakdown = {
  category: string;
  name?: string;
  domain?: string;
  users?: number;
  providers?: number;
  verified?: number;
  requests?: number;
  completed?: number;
};

type PlatformAnalytics = {
  period: {
    fromDate: string;
    toDate: string;
    previousFromDate: string;
    previousToDate: string;
  };
  updatedAt: string;
  totals: {
    registeredUsers: number;
    activeAccounts: number;
    houseSeekers: number;
    serviceProviders: number;
    properties: number;
    rentalUnits: number;
    occupiedRentalUnits: number;
    vacantRentalUnits: number;
    occupancyPercent: number | null;
    listings: number;
    enquiries: number;
    rentalApplications: number;
    openRentalApplications: number;
    serviceRequests: number;
    completedServiceRequests: number;
    pendingProviderVerifications: number;
    verifiedProviderProfiles: number;
    newUsers: number;
    newListings: number;
    newProviders: number;
    newRentalApplications: number;
    newServiceRequests: number;
  };
  growth: {
    usersPercent: number | null;
    listingsPercent: number | null;
    providersPercent: number | null;
  };
  providersByCategory: CategoryBreakdown[];
  profileComposition: CategoryBreakdown[];
  propertiesByCounty: Array<{ county: string; properties: number }>;
  listingsByStatus: Breakdown[];
  rentalApplicationsByStatus: Breakdown[];
  serviceRequestsByStatus: Breakdown[];
  serviceRequestsByCategory: CategoryBreakdown[];
  trends: Point[];
  recentBusinessActivity: Array<{
    source: string;
    label: string;
    createdAt: string;
  }>;
};

type FinanceAnalytics = {
  period: { fromDate: string; toDate: string };
  updatedAt: string;
  currencies: Array<{
    currency: string;
    completed: number;
    pending: number;
    failed: number;
    reversed: number;
    confirmedPaymentAmount: string;
  }>;
  daily: Array<{
    date: string;
    currency: string;
    completed: number;
    pending: number;
    failed: number;
    confirmedPaymentAmount: string;
  }>;
  recentPayments: Array<{
    status: string;
    currency: string;
    amount: string;
    paymentDate: string;
  }>;
};

type DateRange = { fromDate: string; toDate: string };
type Series = { key: string; label: string; color: string };

const DAY_MS = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
const offsetDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);
const formatNumber = (value: number) => new Intl.NumberFormat().format(value);
const formatPercent = (value: number | null) =>
  value === null
    ? "No comparable baseline"
    : `${value > 0 ? "+" : ""}${value.toFixed(1)}% vs previous period`;
const formatTimestamp = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString();
};
const queryFor = (range: DateRange) => new URLSearchParams(range).toString();

function DateRangeFilter({
  range,
  onChange,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
}) {
  const [preset, setPreset] = useState("30");
  const [draftRange, setDraftRange] = useState(range);
  const applyPreset = (value: string) => {
    setPreset(value);
    const end = today();
    if (value === "custom") {
      setDraftRange(range);
      return;
    }
    const start =
      value === "today"
        ? end
        : value === "year"
          ? `${end.slice(0, 4)}-01-01`
          : offsetDate(end, -(Number(value) - 1));
    onChange({ fromDate: start, toDate: end });
  };

  return (
    <form
      className="admin-analytics-range"
      aria-label="Analytics date range"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          draftRange.fromDate &&
          draftRange.toDate &&
          draftRange.fromDate <= draftRange.toDate &&
          draftRange.toDate <= today()
        ) {
          onChange(draftRange);
        }
      }}
    >
      <label>
        <span>Period</span>
        <select
          aria-label="Analytics period"
          value={preset}
          onChange={(event) => applyPreset(event.target.value)}
        >
          <option value="today">Today</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="year">This year</option>
          <option value="custom">Custom range</option>
        </select>
      </label>
      {preset === "custom" && (
        <>
          <label>
            <span>From</span>
            <input
              aria-label="Analytics start date"
              type="date"
              max={draftRange.toDate || today()}
              value={draftRange.fromDate}
              onChange={(event) =>
                setDraftRange({ ...draftRange, fromDate: event.target.value })
              }
            />
          </label>
          <label>
            <span>To</span>
            <input
              aria-label="Analytics end date"
              type="date"
              min={draftRange.fromDate}
              max={today()}
              value={draftRange.toDate}
              onChange={(event) =>
                setDraftRange({ ...draftRange, toDate: event.target.value })
              }
            />
          </label>
          <button className="workspace-button workspace-button-secondary">
            Apply range
          </button>
        </>
      )}
    </form>
  );
}

function Metric({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  note?: string;
  icon: typeof Users;
}) {
  return (
    <article className="admin-intelligence-metric">
      <span className="admin-intelligence-metric-icon">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span>{label}</span>
      <strong>{typeof value === "number" ? formatNumber(value) : value}</strong>
      {note && <small>{note}</small>}
    </article>
  );
}

function TrendChart({
  title,
  description,
  data,
  series,
  valueSuffix = "",
}: {
  title: string;
  description: string;
  data: Array<Record<string, string | number>>;
  series: Series[];
  valueSuffix?: string;
}) {
  const chartSeries = series.map((item) => ({
    ...item,
    values: data.map((point) => Number(point[item.key] ?? 0)),
  }));
  const hasActivity = chartSeries.some((item) =>
    item.values.some((value) => value > 0),
  );
  const max = Math.max(1, ...chartSeries.flatMap((item) => item.values));
  const width = 760;
  const height = 220;
  const left = 44;
  const right = 18;
  const top = 14;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const x = (index: number) =>
    left +
    (data.length < 2 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth);
  const y = (value: number) => top + plotHeight - (value / max) * plotHeight;
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  const labels =
    data.length <= 1
      ? [0]
      : [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];

  return (
    <section className="workspace-panel admin-intelligence-chart">
      <div className="workspace-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <BarChart3 size={18} aria-hidden="true" />
      </div>
      {data.length === 0 || !hasActivity ? (
        <WorkspaceEmpty message="No recorded activity in this period." />
      ) : (
        <div
          className="admin-intelligence-chart-canvas"
          role="img"
          aria-label={`${title}. ${description}`}
        >
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={left}
                  x2={width - right}
                  y1={y(tick)}
                  y2={y(tick)}
                  className="admin-chart-gridline"
                />
                <text x={left - 8} y={y(tick) + 4} textAnchor="end">
                  {formatNumber(tick)}
                </text>
              </g>
            ))}
            {chartSeries.map((item) => (
              <g key={item.key}>
                <polyline
                  points={item.values
                    .map((value, index) => `${x(index)},${y(value)}`)
                    .join(" ")}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {item.values.map((value, index) => (
                  <circle
                    key={`${item.key}-${index}`}
                    cx={x(index)}
                    cy={y(value)}
                    r="3"
                    fill={item.color}
                  />
                ))}
              </g>
            ))}
            {labels.map((index) => (
              <text
                key={index}
                x={x(index)}
                y={height - 8}
                textAnchor={
                  index === 0
                    ? "start"
                    : index === data.length - 1
                      ? "end"
                      : "middle"
                }
              >
                {String(data[index]?.date ?? "")}
              </text>
            ))}
          </svg>
          <div className="admin-intelligence-legend">
            {series.map((item) => (
              <span key={item.key}>
                <i style={{ backgroundColor: item.color }} />
                {item.label}
                {valueSuffix}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Breakdown({
  title,
  description,
  rows,
  labelKey = "status",
  valueKey = "count",
}: {
  title: string;
  description: string;
  rows: Array<Record<string, string | number>>;
  labelKey?: string;
  valueKey?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => Number(row[valueKey] ?? 0)));
  return (
    <section className="workspace-panel admin-intelligence-breakdown">
      <div className="workspace-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <WorkspaceEmpty message="No records are available for this breakdown." />
      ) : (
        <ul>
          {rows.map((row) => {
            const value = Number(row[valueKey] ?? 0);
            return (
              <li key={String(row[labelKey])}>
                <span>{String(row[labelKey]).replaceAll("_", " ")}</span>
                <span className="admin-intelligence-bar">
                  <i style={{ width: `${(value / max) * 100}%` }} />
                </span>
                <strong>{formatNumber(value)}</strong>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function GrowthNote({ value }: { value: number | null }) {
  if (value === null)
    return <span className="admin-growth-note">No baseline</span>;
  const PositiveIcon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`admin-growth-note ${value >= 0 ? "is-positive" : "is-negative"}`}
    >
      <PositiveIcon size={14} aria-hidden="true" />
      {formatPercent(value)}
    </span>
  );
}

function FinanceSection({
  range,
  permitted,
}: {
  range: DateRange;
  permitted: boolean;
}) {
  const [data, setData] = useState<FinanceAnalytics | null>(null);
  const [error, setError] = useState("");
  const query = queryFor(range);

  useEffect(() => {
    if (!permitted || !range.fromDate || !range.toDate) return;
    let active = true;
    void apiFetch<FinanceAnalytics>(`/admin/finance/trends?${query}`).then(
      (result) => {
        if (!active) return;
        if (!result.ok) {
          setData(null);
          setError(
            `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
          );
          return;
        }
        if (
          !result.data ||
          !Array.isArray(result.data.currencies) ||
          !Array.isArray(result.data.daily) ||
          !Array.isArray(result.data.recentPayments)
        ) {
          setData(null);
          setError(
            "The finance analytics API returned an unexpected response.",
          );
          return;
        }
        setData(result.data);
        setError("");
      },
    );
    return () => {
      active = false;
    };
  }, [permitted, query, range.fromDate, range.toDate]);

  const [currency, setCurrency] = useState("");
  const availableCurrencies = data?.currencies ?? [];
  const activeCurrency =
    availableCurrencies.find((item) => item.currency === currency)?.currency ??
    availableCurrencies[0]?.currency ??
    "";
  const daily = useMemo(
    () =>
      (data?.daily ?? []).filter((item) => item.currency === activeCurrency),
    [activeCurrency, data],
  );
  const outcomes = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; completed: number; pending: number; failed: number }
    >();
    for (const row of data?.daily ?? []) {
      const current = byDate.get(row.date) ?? {
        date: row.date,
        completed: 0,
        pending: 0,
        failed: 0,
      };
      current.completed += row.completed;
      current.pending += row.pending;
      current.failed += row.failed;
      byDate.set(row.date, current);
    }
    return [...byDate.values()];
  }, [data]);

  if (!permitted) {
    return (
      <section className="workspace-panel admin-intelligence-section">
        <div className="workspace-panel-heading">
          <div>
            <h2>Financial activity</h2>
            <p>Restricted to administrators with finance overview access.</p>
          </div>
          <CircleDollarSign size={18} aria-hidden="true" />
        </div>
        <WorkspaceEmpty message="Financial analytics are not available to this account." />
      </section>
    );
  }

  return (
    <section className="admin-intelligence-section">
      <div className="admin-intelligence-section-heading">
        <div>
          <p className="workspace-eyebrow">Finance</p>
          <h2>Payment activity</h2>
          <p>
            Completed payment transaction amounts by payment date. These
            collections are not platform revenue, landlord earnings, or provider
            payouts.
          </p>
        </div>
        {availableCurrencies.length > 1 && (
          <label className="admin-analytics-currency">
            <span>Currency</span>
            <select
              aria-label="Payment chart currency"
              value={activeCurrency}
              onChange={(event) => setCurrency(event.target.value)}
            >
              {availableCurrencies.map((item) => (
                <option key={item.currency} value={item.currency}>
                  {item.currency}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && <WorkspaceError message={error} />}
      {error ? null : !data ? (
        <WorkspaceEmpty message="Loading authorized payment analytics…" />
      ) : data.currencies.length === 0 ? (
        <WorkspaceEmpty message="No payment transactions were recorded in this period." />
      ) : (
        <>
          <div className="admin-intelligence-metrics admin-intelligence-finance-metrics">
            {data.currencies.map((item) => (
              <div
                className="admin-intelligence-finance-summary"
                key={item.currency}
              >
                <Metric
                  label={`Confirmed payment value (${item.currency})`}
                  value={Number(item.confirmedPaymentAmount).toLocaleString()}
                  note="Completed transactions in selected dates"
                  icon={CircleDollarSign}
                />
                <Metric
                  label="Completed"
                  value={item.completed}
                  note="Successful transactions"
                  icon={Activity}
                />
                <Metric
                  label="Pending"
                  value={item.pending}
                  note="Pending or processing"
                  icon={Clock3}
                />
                <Metric
                  label="Failed"
                  value={item.failed}
                  note="Failed payment attempts"
                  icon={CircleDollarSign}
                />
              </div>
            ))}
          </div>
          <div className="admin-intelligence-chart-grid">
            <TrendChart
              title={`Completed payment value (${activeCurrency})`}
              description="Sum of completed payment transactions by payment date; not revenue."
              data={daily.map((item) => ({
                date: item.date,
                amount: Number(item.confirmedPaymentAmount),
              }))}
              series={[
                { key: "amount", label: activeCurrency, color: "#087f5b" },
              ]}
            />
            <TrendChart
              title="Transaction outcomes"
              description="Daily transaction counts. Pending includes processing attempts."
              data={outcomes}
              series={[
                { key: "completed", label: "Completed", color: "#087f5b" },
                { key: "pending", label: "Pending", color: "#d49112" },
                { key: "failed", label: "Failed", color: "#c5443f" },
              ]}
            />
          </div>
          <section className="workspace-panel admin-intelligence-feed">
            <div className="workspace-panel-heading">
              <div>
                <h2>Recent payment outcomes</h2>
                <p>
                  Transaction status and attempted amount, visible only with
                  finance overview permission.
                </p>
              </div>
            </div>
            {data.recentPayments.length === 0 ? (
              <WorkspaceEmpty message="No payment transactions were recorded in this period." />
            ) : (
              <ul>
                {data.recentPayments.map((item, index) => (
                  <li key={`${item.paymentDate}-${item.status}-${index}`}>
                    <span>
                      Payment {item.status}
                      <small>
                        {item.currency} {Number(item.amount).toLocaleString()}
                      </small>
                    </span>
                    <time dateTime={item.paymentDate}>
                      {formatTimestamp(item.paymentDate)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}

export default function AdminIntelligencePage({
  detailed = false,
}: {
  detailed?: boolean;
}) {
  const { user } = useAuth();
  const permissions = user?.permissions ?? [];
  const canViewPlatform = permissions.includes("admin.users.view");
  const canViewFinance = permissions.includes("finance.overview.view");
  const canViewAudit = permissions.includes("admin.audit.view");
  const canModerate = permissions.includes("property.moderate");
  const [range, setRange] = useState<DateRange>({
    fromDate: offsetDate(today(), -29),
    toDate: today(),
  });
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [error, setError] = useState("");
  const [audit, setAudit] = useState<Array<Record<string, unknown>> | null>(
    null,
  );
  const [auditError, setAuditError] = useState("");
  const [moderationCount, setModerationCount] = useState<number | null>(null);
  const query = queryFor(range);

  useEffect(() => {
    if (!canViewPlatform || !range.fromDate || !range.toDate) return;
    let active = true;
    void apiFetch<PlatformAnalytics>(
      `/auth/admin/analytics/overview?${query}`,
    ).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setData(null);
        setError(
          `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
        );
        return;
      }
      setData(result.data);
      setError("");
    });
    return () => {
      active = false;
    };
  }, [canViewPlatform, query, range.fromDate, range.toDate]);

  useEffect(() => {
    if (!canViewAudit) return;
    let active = true;
    void apiFetch<{ events: Array<Record<string, unknown>> }>(
      "/auth/admin/audit?limit=8&offset=0",
    ).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setAudit(null);
        setAuditError(
          `${result.status ? `HTTP ${result.status}: ` : ""}${result.message}`,
        );
        return;
      }
      if (!Array.isArray(result.data?.events)) {
        setAudit(null);
        setAuditError(
          "The administrator audit API returned an unexpected response.",
        );
        return;
      }
      setAudit(result.data.events);
      setAuditError("");
    });
    return () => {
      active = false;
    };
  }, [canViewAudit]);

  useEffect(() => {
    if (!canModerate) return;
    let active = true;
    void apiFetch<{ total: number }>(
      "/landlord/moderation/queue?status=pending_review&limit=1&offset=0",
    ).then((result) => {
      if (!active) return;
      setModerationCount(result.ok ? result.data.total : null);
    });
    return () => {
      active = false;
    };
  }, [canModerate]);

  const trendRegistration = useMemo(
    () =>
      (data?.trends ?? []).map((item) => ({
        date: item.date,
        registrations: item.registrations,
        listings: item.listings,
        providers: item.providers,
      })),
    [data],
  );
  const marketplaceActivity = useMemo(
    () =>
      (data?.trends ?? []).map((item) => ({
        date: item.date,
        enquiries: item.enquiries,
        applications: item.rentalApplications,
        requests: item.serviceRequests,
      })),
    [data],
  );
  const currentTitle = detailed ? "Platform analytics" : "Executive overview";

  return (
    <div className="admin-intelligence">
      <WorkspaceHeading
        eyebrow={detailed ? "Management intelligence" : "Platform overview"}
        title={currentTitle}
        description={
          detailed
            ? "Explore verified platform growth and marketplace activity. All trends use recorded events only."
            : "A concise, evidence-based view of platform growth, marketplace activity, operations and authorized financial performance."
        }
      />
      <DateRangeFilter range={range} onChange={setRange} />
      <p className="admin-intelligence-period-note">
        Comparing {range.fromDate} through {range.toDate} with the previous
        equally sized period. Growth is omitted when no prior baseline exists.
      </p>

      {canViewPlatform && error && <WorkspaceError message={error} />}
      {!canViewPlatform && !canViewFinance && (
        <WorkspaceEmpty message="No analytics are available for this account's permissions." />
      )}
      {canViewPlatform && !data ? (
        <WorkspaceEmpty message="Loading platform analytics…" />
      ) : data ? (
        <>
          <section className="admin-intelligence-section">
            <div className="admin-intelligence-section-heading">
              <div>
                <p className="workspace-eyebrow">Platform health</p>
                <h2>Growth and current scale</h2>
                <p>
                  Current profile counts plus activity recorded in the selected
                  period. “Active accounts” means accounts currently enabled,
                  not daily active users.
                </p>
              </div>
              <span className="admin-intelligence-updated">
                Data snapshot: {formatTimestamp(data.updatedAt)}
              </span>
            </div>
            <div className="admin-intelligence-metrics">
              <Metric
                label="Registered users"
                value={data.totals.registeredUsers}
                note={`${formatNumber(data.totals.newUsers)} new in period`}
                icon={Users}
              />
              <Metric
                label="Active accounts"
                value={data.totals.activeAccounts}
                note="Enabled account status; not usage activity"
                icon={Activity}
              />
              <Metric
                label="House seekers"
                value={data.totals.houseSeekers}
                note="Registration type"
                icon={Users}
              />
              <Metric
                label="Service providers"
                value={data.totals.serviceProviders}
                note={`${formatNumber(data.totals.verifiedProviderProfiles)} approved provider profiles`}
                icon={Users}
              />
              <Metric
                label="Properties"
                value={data.totals.properties}
                note={`${formatNumber(data.totals.rentalUnits)} inventory units`}
                icon={Building2}
              />
              <Metric
                label="Rental listings"
                value={data.totals.listings}
                note={`${formatNumber(data.totals.newListings)} created in period`}
                icon={Building2}
              />
              <Metric
                label="Unit occupancy"
                value={
                  data.totals.occupancyPercent === null
                    ? "Not available"
                    : `${data.totals.occupancyPercent.toFixed(1)}%`
                }
                note={`${formatNumber(data.totals.occupiedRentalUnits)} occupied · ${formatNumber(data.totals.vacantRentalUnits)} vacant; other statuses excluded`}
                icon={Building2}
              />
              <Metric
                label="Rental enquiries"
                value={data.totals.enquiries}
                note="Recorded enquiry records"
                icon={Activity}
              />
              <Metric
                label="Service requests"
                value={data.totals.serviceRequests}
                note={`${formatNumber(data.totals.completedServiceRequests)} completed`}
                icon={Activity}
              />
            </div>
          </section>

          <section className="admin-intelligence-section">
            <div className="admin-intelligence-section-heading">
              <div>
                <p className="workspace-eyebrow">Growth intelligence</p>
                <h2>Acquisition and marketplace activity</h2>
                <p>Daily recorded events, with no synthetic history.</p>
              </div>
            </div>
            <div className="admin-intelligence-growth-summary">
              <div>
                <span>New registrations</span>
                <strong>{formatNumber(data.totals.newUsers)}</strong>
                <GrowthNote value={data.growth.usersPercent} />
              </div>
              <div>
                <span>New listings</span>
                <strong>{formatNumber(data.totals.newListings)}</strong>
                <GrowthNote value={data.growth.listingsPercent} />
              </div>
              <div>
                <span>New providers</span>
                <strong>{formatNumber(data.totals.newProviders)}</strong>
                <GrowthNote value={data.growth.providersPercent} />
              </div>
            </div>
            <div className="admin-intelligence-chart-grid">
              <TrendChart
                title="User, property and provider growth"
                description="New registrations, rental listings and provider profiles created per day."
                data={trendRegistration}
                series={[
                  {
                    key: "registrations",
                    label: "Registrations",
                    color: "#087f5b",
                  },
                  { key: "listings", label: "Listings", color: "#3867b0" },
                  {
                    key: "providers",
                    label: "Provider profiles",
                    color: "#d49112",
                  },
                ]}
              />
              <TrendChart
                title="Marketplace demand"
                description="New property enquiries, rental applications and service requests per day."
                data={marketplaceActivity}
                series={[
                  { key: "enquiries", label: "Enquiries", color: "#3867b0" },
                  {
                    key: "applications",
                    label: "Applications",
                    color: "#087f5b",
                  },
                  {
                    key: "requests",
                    label: "Service requests",
                    color: "#d49112",
                  },
                ]}
              />
            </div>
          </section>

          <section className="admin-intelligence-section">
            <div className="admin-intelligence-section-heading">
              <div>
                <p className="workspace-eyebrow">Operations</p>
                <h2>Marketplace health and workload</h2>
                <p>
                  Current status inventories and selected-period application,
                  verification and request activity.
                </p>
              </div>
            </div>
            <div className="admin-intelligence-metrics admin-intelligence-compact-metrics">
              <Metric
                label="Applications in progress"
                value={data.totals.openRentalApplications}
                note={`${formatNumber(data.totals.newRentalApplications)} new in period`}
                icon={Activity}
              />
              <Metric
                label="Pending provider verification"
                value={data.totals.pendingProviderVerifications}
                note="Submitted or pending review"
                icon={Clock3}
              />
              <Metric
                label="Moderation queue"
                value={
                  canModerate
                    ? (moderationCount ?? "Unavailable")
                    : "Restricted"
                }
                note={
                  canModerate
                    ? "Pending review from authorized queue"
                    : "Requires listing-moderation permission"
                }
                icon={Building2}
              />
              <Metric
                label="Support cases"
                value="Not tracked here"
                note="No authoritative global support metric endpoint"
                icon={Activity}
              />
            </div>
            <div className="admin-intelligence-chart-grid">
              <Breakdown
                title="Rental listing status"
                description="Current listing lifecycle status counts."
                rows={data.listingsByStatus}
              />
              <Breakdown
                title="Rental applications"
                description="Current application lifecycle status counts."
                rows={data.rentalApplicationsByStatus}
              />
              <Breakdown
                title="Service request status"
                description="Current service-request lifecycle status counts."
                rows={data.serviceRequestsByStatus}
              />
            </div>
          </section>

          {detailed && (
            <section className="admin-intelligence-section">
              <div className="admin-intelligence-section-heading">
                <div>
                  <p className="workspace-eyebrow">Category and location</p>
                  <h2>Platform composition</h2>
                  <p>
                    Profile categories are not mutually exclusive when one
                    person has multiple specialized profiles. Geographic
                    property counts show only the 20 largest recorded counties.
                  </p>
                </div>
              </div>
              <div className="admin-intelligence-chart-grid">
                <Breakdown
                  title="Registered profile categories"
                  description="Distinct accounts by specialized profile category."
                  rows={data.profileComposition}
                  labelKey="category"
                  valueKey="users"
                />
                <Breakdown
                  title="Service providers by category"
                  description="Distinct provider accounts and approved profiles."
                  rows={data.providersByCategory.map((row) => ({
                    category: `${row.category} · ${row.verified ?? 0} verified`,
                    providers: row.providers ?? 0,
                  }))}
                  labelKey="category"
                  valueKey="providers"
                />
                <Breakdown
                  title="Service demand by category"
                  description="Requests created during the selected period."
                  rows={data.serviceRequestsByCategory.map((row) => ({
                    category: row.name ?? row.category,
                    requests: row.requests ?? 0,
                  }))}
                  labelKey="category"
                  valueKey="requests"
                />
                <Breakdown
                  title="Property distribution"
                  description="Property inventory by recorded county."
                  rows={data.propertiesByCounty.map((row) => ({
                    county: row.county,
                    properties: row.properties,
                  }))}
                  labelKey="county"
                  valueKey="properties"
                />
              </div>
            </section>
          )}
        </>
      ) : null}

      {data && (
        <section className="admin-intelligence-chart-grid">
          <ActivityFeed rows={data.recentBusinessActivity} />
          {canViewAudit ? (
            <AdminAuditFeed rows={audit} error={auditError} />
          ) : (
            <section className="workspace-panel admin-intelligence-feed">
              <div className="workspace-panel-heading">
                <div>
                  <h2>Administrator audit</h2>
                  <p>Separate from business activity.</p>
                </div>
              </div>
              <WorkspaceEmpty message="Authorization audit requires admin.audit.view." />
            </section>
          )}
        </section>
      )}
      <FinanceSection range={range} permitted={canViewFinance} />
      <p className="admin-intelligence-source-note">
        Source: platform PostgreSQL account, profile, property, marketplace and
        payment records. Financial activity is separately permission-gated.
        Listing impressions, daily active usage, platform revenue, commissions,
        provider payouts, and global arrears are not reported because the Admin
        analytics source does not currently expose authoritative measures for
        them.
      </p>
    </div>
  );
}

function ActivityFeed({
  rows,
}: {
  rows: PlatformAnalytics["recentBusinessActivity"];
}) {
  return (
    <section className="workspace-panel admin-intelligence-feed">
      <div className="workspace-panel-heading">
        <div>
          <h2>Recent business activity</h2>
          <p>
            Registrations, marketplace decisions, rental and service operations,
            and payment outcomes.
          </p>
        </div>
      </div>
      {rows.length === 0 ? (
        <WorkspaceEmpty message="No business activity in this date range." />
      ) : (
        <ul>
          {rows.map((row, index) => (
            <li key={`${row.source}-${row.createdAt}-${index}`}>
              <span className="admin-activity-dot" />
              <span>
                {row.label}
                <small>{row.source.replaceAll("_", " ")}</small>
              </span>
              <time dateTime={row.createdAt}>
                {formatTimestamp(row.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AdminAuditFeed({
  rows,
  error,
}: {
  rows: Array<Record<string, unknown>> | null;
  error: string;
}) {
  return (
    <section className="workspace-panel admin-intelligence-feed">
      <div className="workspace-panel-heading">
        <div>
          <h2>Administrator audit</h2>
          <p>Authorization decisions and administrative activity.</p>
        </div>
      </div>
      {error ? (
        <WorkspaceError message={error} />
      ) : !rows ? (
        <WorkspaceEmpty message="Loading authorized audit events…" />
      ) : rows.length === 0 ? (
        <WorkspaceEmpty message="No recent audit events." />
      ) : (
        <ul>
          {rows.map((row, index) => (
            <li key={String(row.id ?? index)}>
              <span className="admin-activity-dot is-audit" />
              <span>
                {String(row.action ?? row.permissionId ?? "Audit event")}
                <small>{String(row.decision ?? "Recorded")}</small>
              </span>
              <time>
                {formatTimestamp(String(row.createdAt ?? row.timestamp ?? ""))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
