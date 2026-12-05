import * as repo from './admin-finance.repository.js';

export type OverviewQuery = { fromDate?: string; toDate?: string };
export type TrendsQuery = { fromDate: string; toDate: string };
export type TransactionQuery = { search?: string; status?: string; provider?: string; fromDate?: string; toDate?: string; limit: number; offset: number };
export type InvoiceQuery = { search?: string; status?: string; propertyId?: string; tenantId?: string; fromDate?: string; toDate?: string; limit: number; offset: number };
export type ReceiptQuery = { search?: string; status?: string; propertyId?: string; limit: number; offset: number };
export type ReconciliationQuery = { status?: string; provider?: string; limit: number; offset: number };
export type ReconciliationExceptionQuery = { status?: string; batchId?: string; limit: number; offset: number };
export type DepositQuery = { search?: string; status?: string; propertyId?: string; limit: number; offset: number };
export type AuditQuery = { type?: string; fromDate?: string; toDate?: string; limit: number; offset: number };

export async function overview(query: OverviewQuery) { return repo.overview(query); }
export async function trends(query: TrendsQuery) { return repo.trends(query); }
export async function transactions(query: TransactionQuery) { return repo.transactions(query); }
export async function transactionDetail(id: string) { return repo.transactionDetail(id); }
export async function invoices(query: InvoiceQuery) { return repo.invoices(query); }
export async function invoiceDetail(id: string) { return repo.invoiceDetail(id); }
export async function receipts(query: ReceiptQuery) { return repo.receipts(query); }
export async function receiptDetail(id: string) { return repo.receiptDetail(id); }
export async function reconciliationBatches(query: ReconciliationQuery) { return repo.reconciliationBatches(query); }
export async function reconciliationBatchDetail(id: string) { return repo.reconciliationBatchDetail(id); }
export async function reconciliationExceptions(query: ReconciliationExceptionQuery) { return repo.reconciliationExceptions(query); }
export async function deposits(query: DepositQuery) { return repo.deposits(query); }
export async function depositDetail(id: string) { return repo.depositDetail(id); }
export async function audit(query: AuditQuery) { return repo.audit(query); }
export async function integrations() { return repo.integrations(); }
