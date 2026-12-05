import { Router } from "express";
import { validate } from "../../middleware/validate.js";
import {
  requireAuth,
  requirePermission,
} from "../auth/authorization.middleware.js";
import * as controller from "./admin-analytics.controller.js";
import { overviewQuerySchema } from "./admin-analytics.schema.js";

export function createAdminAnalyticsRouter(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get(
    "/overview",
    requirePermission("admin.users.view"),
    validate(overviewQuerySchema, "query"),
    controller.overview,
  );
  return router;
}
