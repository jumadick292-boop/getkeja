import { z } from "zod";

const filtersSchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    status: z.string().trim().max(40).optional(),
    provider: z.string().trim().max(50).optional(),
    propertyId: z.string().uuid().optional(),
    propertyType: z.string().trim().max(50).optional(),
    city: z.string().trim().max(100).optional(),
    county: z.string().trim().max(100).optional(),
    type: z.string().trim().max(40).optional(),
    fromDate: z.iso.date().optional(),
    toDate: z.iso.date().optional(),
  })
  .strict()
  .superRefine(({ fromDate, toDate }, context) => {
    if (!fromDate || !toDate) return;
    const from = Date.parse(`${fromDate}T00:00:00.000Z`);
    const to = Date.parse(`${toDate}T00:00:00.000Z`);
    if (from > to) {
      context.addIssue({
        code: "custom",
        path: ["toDate"],
        message: "toDate must not be before fromDate",
      });
    } else if ((to - from) / 86_400_000 > 365) {
      context.addIssue({
        code: "custom",
        path: ["toDate"],
        message: "Date range cannot exceed 366 days",
      });
    }
  });

export const exportRequestSchema = z
  .object({
    report: z.enum([
      "platform-overview",
      "user-growth",
      "marketplace-activity",
      "users",
      "provider-verifications",
      "properties",
      "listings",
      "applications",
      "tenancies",
      "moderation-history",
      "transactions",
      "invoices",
      "receipts",
      "deposits",
      "wallet-accounts",
      "wallet-ledger",
      "financial-trends",
      "admin-audit",
      "financial-audit",
    ]),
    format: z.enum(["csv", "xlsx", "pdf"]),
    filters: filtersSchema.default({}),
    columns: z.array(z.string().trim().min(1).max(64)).max(40).optional(),
  })
  .strict();

export const exportHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export type ExportRequest = z.infer<typeof exportRequestSchema>;
export type ExportFilters = z.infer<typeof filtersSchema>;
export type ExportHistoryQuery = z.infer<typeof exportHistoryQuerySchema>;
