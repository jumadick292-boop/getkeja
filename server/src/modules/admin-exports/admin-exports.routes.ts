import { Router } from "express";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../auth/authorization.middleware.js";
import * as controller from "./admin-exports.controller.js";
import {
  exportHistoryQuerySchema,
  exportRequestSchema,
} from "./admin-exports.schema.js";

export function createAdminExportsRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get("/reports", controller.listReports);
  router.get(
    "/history",
    validate(exportHistoryQuerySchema, "query"),
    controller.history,
  );
  router.post(
    "/",
    createRateLimiter({
      windowMs: 60_000,
      max: 10,
      keyPrefix: "admin:exports",
      identifierField: "userId",
    }),
    validate(exportRequestSchema),
    controller.createExport,
  );
  return router;
}
