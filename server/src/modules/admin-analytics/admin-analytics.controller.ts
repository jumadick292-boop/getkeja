import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.middleware.js";
import type { AnalyticsDateRange } from "./admin-analytics.repository.js";
import * as service from "./admin-analytics.service.js";

export async function overview(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await service.overview(
      req.query as unknown as AnalyticsDateRange,
    );
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
