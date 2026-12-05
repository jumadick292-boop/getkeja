import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requirePermission } from './authorization.middleware.js';
import * as adminController from './admin.controller.js';
import * as authSchema from './auth.schema.js';
import { createAdminAnalyticsRouter } from '../admin-analytics/admin-analytics.routes.js';
import { createAdminExportsRouter } from '../admin-exports/admin-exports.routes.js';

const router = Router();

// Each Admin endpoint requires only the permission for its own operation.
router.use(requireAuth);
router.use('/analytics', createAdminAnalyticsRouter());
router.use('/exports', createAdminExportsRouter());

// Roles
router.get('/roles', requirePermission('admin.roles.manage'), adminController.getRoles);
router.post('/roles', requirePermission('admin.roles.manage'), validate(authSchema.createRoleSchema), adminController.createRole);
router.patch('/roles/:roleId', requirePermission('admin.roles.manage'), validate(authSchema.updateRoleSchema), adminController.updateRole);
router.delete('/roles/:roleId', requirePermission('admin.roles.manage'), adminController.deleteRole);
router.get('/roles/:roleId/permissions', requirePermission('admin.roles.manage'), adminController.getRolePermissions);
router.post('/roles/:roleId/permissions/:permissionId', requirePermission('admin.permissions.manage'), adminController.assignPermissionToRole);
router.delete('/roles/:roleId/permissions/:permissionId', requirePermission('admin.permissions.manage'), adminController.removePermissionFromRole);
router.put('/roles/:roleId/permissions', requirePermission('admin.permissions.manage'), adminController.setRolePermissions);

// Permissions
router.get('/permissions', requirePermission('admin.roles.manage'), adminController.getPermissions);
router.post('/permissions', requirePermission('admin.permissions.manage'), validate(authSchema.createPermissionSchema), adminController.createPermission);

// User role assignments
router.post('/users/:targetUserId/roles', requirePermission('admin.roles.manage'), validate(authSchema.assignRoleToUserSchema), adminController.assignRoleToUser);
router.delete('/users/:targetUserId/roles/:assignmentId', requirePermission('admin.roles.manage'), adminController.removeRoleFromUser);

// Audit
router.get('/audit', requirePermission('admin.audit.view'), validate(authSchema.auditQuerySchema), adminController.getAuthorizationAudit);

export default router;