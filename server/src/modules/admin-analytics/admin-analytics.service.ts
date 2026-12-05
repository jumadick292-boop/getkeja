import * as repo from "./admin-analytics.repository.js";
import type { AnalyticsDateRange } from "./admin-analytics.repository.js";

export async function overview(range: AnalyticsDateRange) {
  return repo.overview(range);
}
