import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import type {
  AuditQuery,
  DepositQuery,
  InvoiceQuery,
  OverviewQuery,
  ReceiptQuery,
  ReconciliationExceptionQuery,
  ReconciliationQuery,
  TrendsQuery,
  TransactionQuery,
} from './admin-finance.service.js';
import * as service from './admin-finance.service.js';

function param(req: AuthenticatedRequest, name: string): string {
  return String(req.params[name]);
}

function send(next: NextFunction, res: Response, promise: Promise<unknown>) {
  promise.then((data) => res.json({ success: true, data })).catch(next);
}

export async function overview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.overview(req.query as unknown as OverviewQuery));
}
export async function trends(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.trends(req.query as unknown as TrendsQuery));
}
export async function transactions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.transactions(req.query as unknown as TransactionQuery));
}
export async function transactionDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.transactionDetail(param(req, 'id')));
}
export async function invoices(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.invoices(req.query as unknown as InvoiceQuery));
}
export async function invoiceDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.invoiceDetail(param(req, 'id')));
}
export async function receipts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.receipts(req.query as unknown as ReceiptQuery));
}
export async function receiptDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.receiptDetail(param(req, 'id')));
}
export async function reconciliationBatches(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.reconciliationBatches(req.query as unknown as ReconciliationQuery));
}
export async function reconciliationBatchDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.reconciliationBatchDetail(param(req, 'id')));
}
export async function reconciliationExceptions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.reconciliationExceptions(req.query as unknown as ReconciliationExceptionQuery));
}
export async function deposits(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.deposits(req.query as unknown as DepositQuery));
}
export async function depositDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.depositDetail(param(req, 'id')));
}
export async function audit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.audit(req.query as unknown as AuditQuery));
}
export async function integrations(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  send(next, res, service.integrations());
}
