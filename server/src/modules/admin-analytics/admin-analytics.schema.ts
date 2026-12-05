import { z } from "zod";

const dateRange = z
  .object({
    fromDate: z.iso.date(),
    toDate: z.iso.date(),
  })
  .strict()
  .superRefine(({ fromDate, toDate }, context) => {
    const from = Date.parse(`${fromDate}T00:00:00.000Z`);
    const to = Date.parse(`${toDate}T00:00:00.000Z`);
    if (from > to) {
      context.addIssue({
        code: "custom",
        path: ["toDate"],
        message: "toDate must be on or after fromDate",
      });
    } else if ((to - from) / 86_400_000 > 365) {
      context.addIssue({
        code: "custom",
        path: ["toDate"],
        message: "Date range cannot exceed 366 days",
      });
    }
  });

export const overviewQuerySchema = dateRange;
export const financeTrendQuerySchema = dateRange;
