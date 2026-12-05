import {
  ForbiddenError,
  HttpError,
  ValidationError,
} from "../../shared/errors.js";
import * as authRepository from "../auth/auth.repository.js";
import * as authorization from "../auth/authorization.service.js";
import * as accountService from "../auth/account.service.js";
import * as adminFinance from "../admin-finance/admin-finance.repository.js";
import * as analytics from "../admin-analytics/admin-analytics.repository.js";
import * as rentalAdmin from "../rental-admin/rental-admin.repository.js";
import * as profileService from "../profile/profile.service.js";
import * as exportRepository from "./admin-exports.repository.js";
import {
  renderCsv,
  renderPdf,
  renderXlsx,
  type ExportColumn,
  type ExportReport,
} from "./admin-exports.render.js";
import type { ExportFilters, ExportRequest } from "./admin-exports.schema.js";

const MAX_ROWS = 5_000;
const PAGE_SIZE = 100;
const statusValues: Partial<Record<ExportRequest["report"], string[]>> = {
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

type ExportDefinition = {
  label: string;
  description: string;
  permission: string;
  superAdminOnly?: boolean;
  filters: string[];
  columns: ExportColumn[];
};

const col = (
  key: string,
  header: string,
  width?: number,
  numFmt?: string,
): ExportColumn => ({
  key,
  header,
  width,
  numFmt:
    numFmt ?? (/(At|Date)$|^date$/.test(key) ? "dd mmm yyyy hh:mm" : undefined),
});

const definitions: Record<ExportRequest["report"], ExportDefinition> = {
  "platform-overview": {
    label: "Platform overview",
    description:
      "Current platform totals and period growth from the Admin analytics aggregation.",
    permission: "admin.users.view",
    filters: ["fromDate", "toDate"],
    columns: [
      col("metric", "Metric", 30),
      col("value", "Value", 18),
      col("unit", "Unit", 18),
    ],
  },
  "user-growth": {
    label: "User and marketplace growth",
    description:
      "Daily registrations, listings, provider onboarding, enquiries and service activity.",
    permission: "admin.users.view",
    filters: ["fromDate", "toDate"],
    columns: [
      col("date", "Date", 16),
      col("registrations", "Registrations", 16),
      col("listings", "Listings", 14),
      col("providers", "Providers", 14),
      col("enquiries", "Enquiries", 14),
      col("rentalApplications", "Rental applications", 20),
      col("serviceRequests", "Service requests", 18),
    ],
  },
  "marketplace-activity": {
    label: "Marketplace activity",
    description:
      "Rental and service request status counts based on available operational records.",
    permission: "rental.operations.view",
    filters: ["fromDate", "toDate"],
    columns: [
      col("domain", "Marketplace", 18),
      col("status", "Status", 22),
      col("count", "Records", 14),
    ],
  },
  users: {
    label: "User accounts",
    description:
      "Admin user list fields only; credentials, tokens and security secrets are excluded.",
    permission: "admin.users.view",
    filters: ["search", "status"],
    columns: [
      col("id", "User ID", 38),
      col("email", "Email", 34),
      col("firstName", "First name", 20),
      col("lastName", "Last name", 20),
      col("accountStatus", "Status", 20),
      col("emailVerified", "Email verified", 16),
      col("phoneVerified", "Phone verified", 16),
      col("createdAt", "Registered at", 26),
    ],
  },
  "provider-verifications": {
    label: "Provider verification queue",
    description:
      "Verification queue records without provider contact details or uploaded documents.",
    permission: "admin.providers.verify",
    superAdminOnly: true,
    filters: ["search", "status"],
    columns: [
      col("id", "Profile ID", 38),
      col("profileCategory", "Category", 22),
      col("displayName", "Display name", 28),
      col("businessName", "Business name", 28),
      col("verificationStatus", "Verification status", 22),
      col("submittedAt", "Submitted at", 26),
      col("completionPercentage", "Completion %", 16, "0.0"),
    ],
  },
  properties: {
    label: "Rental properties",
    description:
      "Property listing and occupancy counts; street addresses are excluded.",
    permission: "rental.operations.view",
    filters: ["search", "status", "propertyType", "city", "county"],
    columns: [
      col("id", "Property ID", 38),
      col("title", "Title", 30),
      col("propertyType", "Type", 18),
      col("status", "Status", 18),
      col("city", "City", 20),
      col("county", "County", 20),
      col("unitCount", "Units", 12, "#,##0"),
      col("vacantUnits", "Vacant units", 16, "#,##0"),
      col("occupiedUnits", "Occupied units", 18, "#,##0"),
      col("listingCount", "Listings", 14, "#,##0"),
      col("createdAt", "Created at", 26),
    ],
  },
  listings: {
    label: "Rental listings",
    description: "Property listing status, rent and location fields.",
    permission: "rental.operations.view",
    filters: ["search", "status", "city", "county"],
    columns: [
      col("id", "Listing ID", 38),
      col("title", "Title", 30),
      col("propertyTitle", "Property", 30),
      col("status", "Status", 18),
      col("rentAmount", "Rent (KES)", 16, "#,##0.00"),
      col("city", "City", 18),
      col("county", "County", 18),
      col("createdAt", "Created at", 26),
    ],
  },
  applications: {
    label: "Rental applications",
    description:
      "Application details without applicant name, email or other direct contact information.",
    permission: "rental.operations.view",
    filters: ["search", "status", "fromDate", "toDate"],
    columns: [
      col("id", "Application ID", 38),
      col("propertyTitle", "Property", 30),
      col("status", "Status", 22),
      col("preferredStartDate", "Preferred start", 18),
      col("preferredEndDate", "Preferred end", 18),
      col("proposedRentAmount", "Proposed rent", 18, "#,##0.00"),
      col("createdAt", "Submitted at", 26),
    ],
  },
  tenancies: {
    label: "Tenancies",
    description:
      "Tenancy status and property details; tenant personal identifiers are excluded.",
    permission: "rental.operations.view",
    filters: ["search", "status"],
    columns: [
      col("id", "Tenancy ID", 38),
      col("propertyTitle", "Property", 30),
      col("unitNumber", "Unit", 16),
      col("status", "Status", 18),
      col("startDate", "Start date", 18),
      col("endDate", "End date", 18),
      col("rentAmount", "Rent", 16, "#,##0.00"),
      col("createdAt", "Created at", 26),
    ],
  },
  "moderation-history": {
    label: "Listing moderation history",
    description:
      "Listing moderation decisions and reasons, limited to moderation history.",
    permission: "property.moderate",
    filters: ["fromDate", "toDate"],
    columns: [
      col("id", "Review ID", 38),
      col("listingId", "Listing ID", 38),
      col("listingTitle", "Listing", 30),
      col("decision", "Decision", 18),
      col("reason", "Reason", 48),
      col("createdAt", "Reviewed at", 26),
    ],
  },
  transactions: {
    label: "Payment transactions",
    description:
      "Authoritative payment transaction status and amount; callback payloads are excluded.",
    permission: "finance.transactions.view",
    filters: ["search", "status", "provider", "fromDate", "toDate"],
    columns: [
      col("transactionReference", "Reference", 30),
      col("provider", "Provider", 18),
      col("amount", "Amount", 16, "#,##0.00"),
      col("currency", "Currency", 12),
      col("status", "Status", 18),
      col("paymentDate", "Payment date", 26),
      col("invoiceNumber", "Invoice", 20),
      col("propertyTitle", "Property", 30),
    ],
  },
  invoices: {
    label: "Rental invoices",
    description:
      "Invoice totals and balances from authoritative invoice records; tenant names are excluded.",
    permission: "finance.invoices.view",
    filters: ["search", "status", "propertyId", "fromDate", "toDate"],
    columns: [
      col("invoiceNumber", "Invoice", 22),
      col("propertyTitle", "Property", 30),
      col("status", "Status", 18),
      col("currency", "Currency", 12),
      col("totalAmount", "Total", 16, "#,##0.00"),
      col("amountPaid", "Paid", 16, "#,##0.00"),
      col("amountOutstanding", "Outstanding", 18, "#,##0.00"),
      col("billingPeriodStart", "Billing from", 18),
      col("billingPeriodEnd", "Billing to", 18),
      col("dueDate", "Due date", 18),
      col("createdAt", "Created at", 26),
    ],
  },
  receipts: {
    label: "Payment receipts",
    description:
      "Issued receipt values and statuses; no provider callback data is included.",
    permission: "finance.receipts.view",
    filters: ["search", "status", "propertyId"],
    columns: [
      col("receiptNumber", "Receipt", 24),
      col("status", "Status", 18),
      col("amount", "Amount", 16, "#,##0.00"),
      col("currency", "Currency", 12),
      col("paymentMethod", "Payment method", 20),
      col("paymentDate", "Payment date", 26),
      col("invoiceNumber", "Invoice", 20),
      col("createdAt", "Created at", 26),
    ],
  },
  deposits: {
    label: "Rental deposits",
    description:
      "Authoritative rental deposit obligations and statuses; tenant names are excluded.",
    permission: "finance.deposits.view",
    filters: ["search", "status", "propertyId"],
    columns: [
      col("propertyTitle", "Property", 30),
      col("status", "Status", 20),
      col("expectedAmount", "Expected amount", 18, "#,##0.00"),
      col("receivedAmount", "Received amount", 18, "#,##0.00"),
      col("outstandingAmount", "Outstanding", 18, "#,##0.00"),
      col("currency", "Currency", 12),
      col("createdAt", "Created at", 26),
    ],
  },
  "wallet-accounts": {
    label: "Wallet accounts",
    description:
      "Wallet account status and ledger-derived balances; wallet-owner identity is excluded.",
    permission: "wallet.admin.view",
    filters: [],
    columns: [
      col("id", "Wallet ID", 38),
      col("ownerType", "Owner type", 18),
      col("purpose", "Purpose", 20),
      col("propertyId", "Property ID", 38),
      col("currency", "Currency", 12),
      col("availableBalance", "Available balance", 20, "#,##0.00"),
      col("pendingBalance", "Pending balance", 20, "#,##0.00"),
      col("status", "Status", 18),
      col("createdAt", "Created at", 26),
    ],
  },
  "wallet-ledger": {
    label: "Wallet ledger entries",
    description:
      "Immutable wallet ledger entries; metadata and wallet-owner identity are excluded.",
    permission: "wallet.admin.transactions.view",
    filters: [],
    columns: [
      col("id", "Entry ID", 38),
      col("direction", "Direction", 16),
      col("balanceClass", "Balance class", 18),
      col("amount", "Amount (minor units)", 22, "#,##0"),
      col("currency", "Currency", 12),
      col("transactionType", "Transaction type", 24),
      col("sourceType", "Source type", 20),
      col("invoiceId", "Invoice ID", 38),
      col("paymentTransactionId", "Payment ID", 38),
      col("propertyId", "Property ID", 38),
      col("createdAt", "Created at", 26),
    ],
  },
  "financial-trends": {
    label: "Payment trends",
    description:
      "Daily payment status counts and confirmed amounts from the payment ledger.",
    permission: "finance.overview.view",
    filters: ["fromDate", "toDate"],
    columns: [
      col("date", "Date", 16),
      col("currency", "Currency", 12),
      col("completed", "Completed", 14, "#,##0"),
      col("pending", "Pending", 14, "#,##0"),
      col("failed", "Failed", 14, "#,##0"),
      col("confirmedPaymentAmount", "Confirmed amount", 22, "#,##0.00"),
    ],
  },
  "admin-audit": {
    label: "Administrative audit history",
    description:
      "Authorization and administrative actions; IP addresses, user agents and metadata are excluded.",
    permission: "admin.audit.view",
    filters: ["fromDate", "toDate"],
    columns: [
      col("createdAt", "Time", 26),
      col("action", "Action", 24),
      col("decision", "Decision", 16),
      col("permissionId", "Permission", 28),
      col("resourceType", "Resource type", 20),
      col("resourceId", "Resource ID", 38),
      col("userId", "Actor user ID", 38),
    ],
  },
  "financial-audit": {
    label: "Financial audit records",
    description: "Financial audit summaries without payment callback payloads.",
    permission: "finance.audit.view",
    filters: ["type", "fromDate", "toDate"],
    columns: [
      col("type", "Record type", 22),
      col("id", "Record ID", 38),
      col("status", "Status", 20),
      col("createdAt", "Recorded at", 26),
    ],
  },
};

function isoDateTime(date: string, endOfDay = false): string {
  return `${date}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`;
}

function assertFilters(
  report: ExportRequest["report"],
  filters: ExportFilters,
): void {
  const allowed = new Set(definitions[report].filters);
  const unsupported = Object.keys(filters).filter(
    (key) =>
      filters[key as keyof ExportFilters] !== undefined && !allowed.has(key),
  );
  if (unsupported.length > 0) {
    throw new ValidationError(
      `Filters are not supported for ${report}: ${unsupported.join(", ")}`,
    );
  }
  const statuses = statusValues[report];
  if (filters.status && statuses && !statuses.includes(filters.status)) {
    throw new ValidationError(`Invalid status filter for ${report}.`);
  }
  if (
    report === "financial-audit" &&
    filters.type &&
    ![
      "callbacks",
      "journals",
      "allocations",
      "receipts",
      "reconciliation",
      "deposits",
    ].includes(filters.type)
  ) {
    throw new ValidationError("Invalid financial audit record type.");
  }
  if (report === "financial-audit" && !filters.type) {
    throw new ValidationError("Select a financial audit record type.");
  }
  if (
    report === "platform-overview" &&
    Boolean(filters.fromDate) !== Boolean(filters.toDate)
  ) {
    throw new ValidationError(
      "Select both dates for a platform overview date range.",
    );
  }
}

async function assertPermission(
  userId: string,
  report: ExportRequest["report"],
): Promise<boolean> {
  const definition = definitions[report];
  if (definition.superAdminOnly)
    return authorization.hasPlatformRole(userId, "super_admin");
  return authorization.hasPermission(userId, definition.permission);
}

export async function listReports(userId: string) {
  const reports = await Promise.all(
    Object.entries(definitions).map(async ([id, definition]) => ({
      id,
      label: definition.label,
      description: definition.description,
      filters: definition.filters,
      columns: definition.columns.map(({ key, header }) => ({ key, header })),
      allowed: await assertPermission(userId, id as ExportRequest["report"]),
    })),
  );
  return reports
    .filter(({ allowed }) => allowed)
    .map(({ allowed: _allowed, ...report }) => report);
}

async function pages<T>(
  load: (
    limit: number,
    offset: number,
  ) => Promise<{ items: T[]; total?: number }>,
): Promise<T[]> {
  const result: T[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
    const page = await load(PAGE_SIZE, offset);
    if (page.total !== undefined && page.total > MAX_ROWS) {
      throw new HttpError(
        `This report has ${page.total} records. Narrow the filters to 5,000 records or fewer.`,
        413,
      );
    }
    result.push(...page.items);
    if (
      page.items.length < PAGE_SIZE ||
      (page.total !== undefined && result.length >= page.total)
    )
      break;
  }
  if (result.length === MAX_ROWS) {
    const next = await load(1, MAX_ROWS);
    if (next.items.length > 0)
      throw new HttpError(
        "This report exceeds the 5,000-record export limit. Narrow the filters and try again.",
        413,
      );
  }
  return result;
}

async function loadRows(
  report: ExportRequest["report"],
  filters: ExportFilters,
): Promise<Record<string, unknown>[]> {
  const listPaged = async (
    fetch: (
      limit: number,
      offset: number,
    ) => Promise<{ items: Record<string, unknown>[]; total: number }>,
  ) => pages(fetch);
  const limit = PAGE_SIZE;

  switch (report) {
    case "platform-overview": {
      const end = filters.toDate ?? new Date().toISOString().slice(0, 10);
      const start =
        filters.fromDate ??
        new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
      const result = await analytics.overview({ fromDate: start, toDate: end });
      return Object.entries(result.totals).map(([metric, value]) => ({
        metric,
        value: value ?? "",
        unit:
          metric.toLowerCase().includes("percent") ||
          metric.toLowerCase().includes("occupancy")
            ? "%"
            : "records",
      }));
    }
    case "user-growth": {
      if (!filters.fromDate || !filters.toDate)
        throw new ValidationError(
          "Select a start and end date for growth exports.",
        );
      const result = await analytics.overview({
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      });
      return result.trends;
    }
    case "marketplace-activity": {
      if (!filters.fromDate || !filters.toDate)
        throw new ValidationError(
          "Select a start and end date for marketplace activity exports.",
        );
      const result = await analytics.overview({
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      });
      return [
        ...result.listingsByStatus.map((row) => ({
          domain: "rental_listings",
          ...row,
        })),
        ...result.rentalApplicationsByStatus.map((row) => ({
          domain: "rental_applications",
          ...row,
        })),
        ...result.serviceRequestsByStatus.map((row) => ({
          domain: "service_requests",
          ...row,
        })),
      ];
    }
    case "users":
      return pages(async (pageSize, offset) => ({
        items: await accountService.listUsers({
          search: filters.search,
          status: filters.status as Parameters<
            typeof accountService.listUsers
          >[0]["status"],
          limit: pageSize,
          offset,
        }),
      }));
    case "provider-verifications":
      return pages(async (pageSize, offset) => {
        const page = await profileService.verification.queue({
          search: filters.search,
          status: filters.status,
          limit: pageSize,
          offset,
        });
        return {
          items: page.rows.map((row) => {
            const {
              id,
              profileCategory,
              displayName,
              businessName,
              verificationStatus,
              submittedAt,
              completionPercentage,
            } = row as Record<string, unknown>;
            return {
              id,
              profileCategory,
              displayName,
              businessName,
              verificationStatus,
              submittedAt,
              completionPercentage,
            };
          }),
          total: page.total,
        };
      });
    case "properties":
      return listPaged((pageSize, offset) =>
        rentalAdmin.properties({
          search: filters.search,
          status: filters.status,
          propertyType: filters.propertyType,
          city: filters.city,
          county: filters.county,
          limit: pageSize,
          offset,
        }),
      );
    case "listings":
      return listPaged((pageSize, offset) =>
        rentalAdmin.listings({
          search: filters.search,
          status: filters.status,
          city: filters.city,
          county: filters.county,
          limit: pageSize,
          offset,
        }),
      );
    case "applications":
      return listPaged((pageSize, offset) =>
        rentalAdmin.applications({
          search: filters.search,
          status: filters.status,
          fromDate: filters.fromDate
            ? isoDateTime(filters.fromDate)
            : undefined,
          toDate: filters.toDate
            ? isoDateTime(filters.toDate, true)
            : undefined,
          limit: pageSize,
          offset,
        }),
      );
    case "tenancies":
      return listPaged((pageSize, offset) =>
        rentalAdmin.tenancies({
          search: filters.search,
          status: filters.status,
          limit: pageSize,
          offset,
        }),
      );
    case "moderation-history":
      return pages(async (pageSize, offset) => ({
        items: (await exportRepository.moderationHistory(
          pageSize,
          offset,
          filters.fromDate,
          filters.toDate,
        )) as Record<string, unknown>[],
      }));
    case "transactions":
      return listPaged((pageSize, offset) =>
        adminFinance.transactions({
          search: filters.search,
          status: filters.status,
          provider: filters.provider,
          fromDate: filters.fromDate
            ? isoDateTime(filters.fromDate)
            : undefined,
          toDate: filters.toDate
            ? isoDateTime(filters.toDate, true)
            : undefined,
          limit: pageSize,
          offset,
        }),
      );
    case "invoices":
      return listPaged((pageSize, offset) =>
        adminFinance.invoices({
          search: filters.search,
          status: filters.status,
          propertyId: filters.propertyId,
          fromDate: filters.fromDate
            ? isoDateTime(filters.fromDate)
            : undefined,
          toDate: filters.toDate
            ? isoDateTime(filters.toDate, true)
            : undefined,
          limit: pageSize,
          offset,
        }),
      );
    case "receipts":
      return listPaged((pageSize, offset) =>
        adminFinance.receipts({
          search: filters.search,
          status: filters.status,
          propertyId: filters.propertyId,
          limit: pageSize,
          offset,
        }),
      );
    case "deposits":
      return listPaged((pageSize, offset) =>
        adminFinance.deposits({
          search: filters.search,
          status: filters.status,
          propertyId: filters.propertyId,
          limit: pageSize,
          offset,
        }),
      );
    case "wallet-accounts":
      return pages(async (pageSize, offset) => ({
        items: (await exportRepository.walletAccounts(
          pageSize,
          offset,
        )) as Record<string, unknown>[],
      }));
    case "wallet-ledger":
      return pages(async (pageSize, offset) => ({
        items: (await exportRepository.walletLedger(
          pageSize,
          offset,
        )) as Record<string, unknown>[],
      }));
    case "financial-trends": {
      if (!filters.fromDate || !filters.toDate)
        throw new ValidationError(
          "Select a start and end date for payment trends.",
        );
      const result = await adminFinance.trends({
        fromDate: filters.fromDate,
        toDate: filters.toDate,
      });
      return result.daily;
    }
    case "admin-audit":
      return pages(async (pageSize, offset) => ({
        items: await authRepository
          .getAuthorizationAuditEvents({
            fromDate: filters.fromDate
              ? new Date(isoDateTime(filters.fromDate))
              : undefined,
            toDate: filters.toDate
              ? new Date(isoDateTime(filters.toDate, true))
              : undefined,
            limit: pageSize,
            offset,
          })
          .then((events) =>
            events.map((event) => ({
              createdAt: event.createdAt,
              action: event.action,
              decision: event.decision,
              permissionId: event.permissionId,
              resourceType: event.resourceType,
              resourceId: event.resourceId,
              userId: event.userId,
            })),
          ),
      }));
    case "financial-audit": {
      return pages(async (pageSize, offset) => {
        const result = await adminFinance.audit({
          type: filters.type as Parameters<
            typeof adminFinance.audit
          >[0]["type"],
          fromDate: filters.fromDate
            ? isoDateTime(filters.fromDate)
            : undefined,
          toDate: filters.toDate
            ? isoDateTime(filters.toDate, true)
            : undefined,
          limit: pageSize,
          offset,
        });
        return {
          items: result.items.map((row) => ({
            type: filters.type ?? "financial_audit",
            id: (row as Record<string, unknown>).id,
            status:
              (row as Record<string, unknown>).status ??
              (row as Record<string, unknown>).processed,
            createdAt:
              (row as Record<string, unknown>).createdAt ??
              (row as Record<string, unknown>).receivedAt,
          })),
        };
      });
    }
  }
}

function filename(report: string, format: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `get-keja-${report}-${date}.${format}`;
}

async function auditExport(input: {
  userId: string;
  sessionId?: string | null;
  report: ExportRequest["report"];
  permission: string;
  allowed: boolean;
  status: "completed" | "failed" | "denied";
  format: ExportRequest["format"];
  rowCount?: number;
  ipAddress: string | null;
  userAgent: string | null;
}) {
  await authRepository.createAuthorizationAuditEvent({
    userId: input.userId,
    sessionId: input.sessionId,
    action: "admin_export",
    resourceType: "admin_export",
    resourceId: null,
    permission: input.permission,
    allowed: input.allowed,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: {
      report: input.report,
      format: input.format,
      status: input.status,
      ...(input.rowCount === undefined ? {} : { rowCount: input.rowCount }),
    },
  });
}

export async function createExport(
  user: { id: string; sessionId?: string | null },
  input: ExportRequest,
  requestMeta: { ipAddress: string | null; userAgent: string | null },
) {
  const definition = definitions[input.report];
  assertFilters(input.report, input.filters);
  const columns = input.columns?.length
    ? definition.columns.filter((column) => input.columns!.includes(column.key))
    : definition.columns;
  if (
    input.columns &&
    (columns.length !== input.columns.length || columns.length === 0)
  ) {
    throw new ValidationError(
      "Choose one or more valid columns for this report.",
    );
  }

  const allowed = await assertPermission(user.id, input.report);
  if (!allowed) {
    await auditExport({
      ...requestMeta,
      userId: user.id,
      sessionId: user.sessionId,
      report: input.report,
      permission: definition.permission,
      allowed: false,
      status: "denied",
      format: input.format,
    });
    throw new ForbiddenError(
      "You do not have permission to export this report.",
    );
  }

  try {
    const rows = await loadRows(input.report, input.filters);
    const selectedRows = rows.map((row) =>
      Object.fromEntries(columns.map(({ key }) => [key, row[key] ?? null])),
    );
    const report: ExportReport = {
      name: definition.label,
      description: definition.description,
      columns,
      rows: selectedRows,
      filters: input.filters,
    };
    const content =
      input.format === "csv"
        ? renderCsv(report)
        : input.format === "xlsx"
          ? await renderXlsx(report)
          : await renderPdf(report);
    await auditExport({
      ...requestMeta,
      userId: user.id,
      sessionId: user.sessionId,
      report: input.report,
      permission: definition.permission,
      allowed: true,
      status: "completed",
      format: input.format,
      rowCount: rows.length,
    });
    return {
      content,
      filename: filename(input.report, input.format),
      contentType:
        input.format === "csv"
          ? "text/csv; charset=utf-8"
          : input.format === "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf",
      rowCount: rows.length,
    };
  } catch (error) {
    await auditExport({
      ...requestMeta,
      userId: user.id,
      sessionId: user.sessionId,
      report: input.report,
      permission: definition.permission,
      allowed: true,
      status: "failed",
      format: input.format,
    });
    throw error;
  }
}

export async function exportHistory(
  userId: string,
  limit: number,
  offset: number,
) {
  const reportEntries = await Promise.all(
    Object.entries(definitions).map(async ([report, definition]) => ({
      report,
      definition,
      allowed: await assertPermission(
        userId,
        report as ExportRequest["report"],
      ),
    })),
  );
  const allowed = reportEntries.filter(({ allowed }) => allowed);
  if (allowed.length === 0)
    throw new ForbiddenError(
      "No export history is available for your permissions.",
    );
  const canViewAll = await authorization.hasPermission(
    userId,
    "admin.audit.view",
  );
  const batches = await Promise.all(
    allowed.map(({ definition }) =>
      authRepository.getAuthorizationAuditEvents({
        action: "admin_export",
        permissionId: definition.permission,
        userId: canViewAll ? undefined : userId,
        resourceType: "admin_export",
        limit: limit + offset,
        offset: 0,
      }),
    ),
  );
  const events = batches
    .flat()
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime(),
    )
    .slice(offset, offset + limit);
  return events.flatMap((event) => {
    const metadata = event.metadata;
    if (!metadata) return [];
    return [
      {
        id: event.id,
        report: metadata.report,
        format: metadata.format,
        status: metadata.status,
        rowCount: metadata.rowCount,
        requestedAt: event.createdAt,
        requestedBy: canViewAll ? event.userId : userId,
        downloadAvailable: false,
        expiresAt: null,
      },
    ];
  });
}
