import type { Request, Response } from 'express';
import type { AuthUser } from '../auth/auth.types.js';
import { ForbiddenError } from '../../shared/errors.js';
import * as depositService from './deposit-management.service.js';
import {
  depositIdSchema,
  deductionIdSchema,
  initiateSettlementSchema,
  managedDepositsQuerySchema,
  proposeDeductionSchema,
  reviewDeductionSchema,
  settlementEvidenceSchema,
  settlementFailureSchema,
  settlementIdSchema,
  tenantDeductionResponseSchema,
} from './deposit-management.schema.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function assertAuth(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

export async function listManagedDeposits(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const filters = managedDepositsQuerySchema.parse(req.query);
  const deposits = await depositService.listManagedDeposits(userId, filters);
  res.json({ success: true, data: { deposits } });
}

export async function getDepositDetail(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { depositId } = depositIdSchema.parse(req.params);
  const deposit = await depositService.getDepositDetail(userId, depositId);
  res.json({ success: true, data: { deposit } });
}

export async function checkDepositEligibility(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { depositId } = depositIdSchema.parse(req.params);
  const eligibility = await depositService.checkSettlementEligibility(userId, depositId);
  res.json({ success: true, data: eligibility });
}

export async function proposeDepositDeduction(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { depositId } = depositIdSchema.parse(req.params);
  const input = proposeDeductionSchema.parse(req.body);
  const deduction = await depositService.proposeDeduction(userId, {
    depositId,
    ...input,
  });
  res.status(201).json({ success: true, data: { deduction } });
}

export async function respondToDepositDeduction(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { deductionId } = deductionIdSchema.parse(req.params);
  const input = tenantDeductionResponseSchema.parse(req.body);
  const result = await depositService.respondToDeduction(userId, {
    deductionId,
    ...input,
  });
  res.json({ success: true, data: result });
}

export async function reviewDepositDeduction(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { deductionId } = deductionIdSchema.parse(req.params);
  const input = reviewDeductionSchema.parse(req.body);
  const result = await depositService.reviewDisputedDeduction(userId, {
    deductionId,
    ...input,
  });
  res.json({ success: true, data: result });
}

export async function initiateDepositSettlement(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { depositId } = depositIdSchema.parse(req.params);
  const input = initiateSettlementSchema.parse(req.body);
  const settlement = await depositService.initiateManualSettlement(userId, {
    depositId,
    ...input,
  });
  res.status(201).json({ success: true, data: { settlement } });
}

export async function submitDepositSettlementEvidence(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { settlementId } = settlementIdSchema.parse(req.params);
  const input = settlementEvidenceSchema.parse(req.body);
  const result = await depositService.submitManualSettlementEvidence(userId, {
    settlementId,
    ...input,
  });
  res.json({ success: true, data: result });
}

export async function confirmDepositSettlement(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { settlementId } = settlementIdSchema.parse(req.params);
  const result = await depositService.confirmManualSettlement(userId, settlementId);
  res.json({ success: true, data: result });
}

export async function failDepositSettlement(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { settlementId } = settlementIdSchema.parse(req.params);
  const { reason } = settlementFailureSchema.parse(req.body);
  const result = await depositService.failManualSettlement(userId, settlementId, reason);
  res.json({ success: true, data: result });
}

export async function reconcileDeposit(
  req: AuthenticatedRequest,
  res: Response,
) {
  const userId = assertAuth(req);
  const { depositId } = depositIdSchema.parse(req.params);
  const reconciliation = await depositService.reconcileDeposit(userId, depositId);
  res.json({ success: true, data: reconciliation });
}
