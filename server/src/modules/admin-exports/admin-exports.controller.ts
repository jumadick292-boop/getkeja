import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.middleware.js";
import * as service from "./admin-exports.service.js";
import { exportHistoryQuerySchema } from "./admin-exports.schema.js";

export async function listReports(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new Error("Authenticated user context is missing");
    res.json({ success: true, data: await service.listReports(userId) });
  } catch (error) {
    next(error);
  }
}

export async function createExport(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new Error("Authenticated user context is missing");
    const result = await service.createExport(
      { id: userId, sessionId: req.session?.id ?? null },
      req.body,
      {
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
      },
    );
    res.setHeader("Content-Type", result.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Export-Row-Count", String(result.rowCount));
    res.status(200).send(result.content);
  } catch (error) {
    next(error);
  }
}

export async function history(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const userId = req.user?.id;
    if (!userId) throw new Error("Authenticated user context is missing");
    const query = exportHistoryQuerySchema.parse(req.query);
    res.json({
      success: true,
      data: await service.exportHistory(userId, query.limit, query.offset),
    });
  } catch (error) {
    next(error);
  }
}
