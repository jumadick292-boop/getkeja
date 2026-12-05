// Statement export rendering (Task 14.6). CSV for spreadsheets and a minimal,
// dependency-free PDF (text-based, paginated) with GetKeja branding + disclaimer.
// No new npm dependency; output is deterministic from the stored snapshot.
import type { StatementSnapshot } from './statements.service.js';

function ascii(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}
function money(n: number | undefined): string { return (n ?? 0).toFixed(2); }

function summaryLines(snap: StatementSnapshot): string[] {
  const l: string[] = [];
  l.push('GETKEJA - LANDLORD FINANCIAL STATEMENT');
  l.push(`Reference: ${snap.reference}`);
  l.push(`Scope: ${snap.scope}${snap.propertyName ? ' - ' + snap.propertyName : ' (portfolio)'}`);
  l.push(`Period: ${snap.period.start} to ${snap.period.endExclusive} (Africa/Nairobi, end exclusive)`);
  l.push(`Generated: ${snap.generatedAt} by ${snap.generatedBy}`);
  l.push(`Status: ${snap.status}  Version: ${snap.version}  Reconciliation: ${snap.reconciliation.status}`);
  l.push('');
  for (const c of snap.currencies) {
    l.push(`Currency ${c.currency}`);
    l.push(`  Opening receivables: ${money(c.opening.receivables)}   Opening payables: ${money(c.opening.payables)}`);
    l.push(`  Opening cash: ${money(c.opening.cash)}   Opening unapplied: ${money(c.opening.unapplied)}`);
    l.push(`  Rent invoiced (income): ${money(c.period.rentInvoiced)}   Rent received (cash): ${money(c.period.rentReceived)}`);
    l.push(`  Rent allocated: ${money(c.period.rentAllocated)}   Unapplied change: ${money(c.period.unappliedChange)}`);
    l.push(`  Refunds/reversals: ${money(c.period.refunds)}`);
    l.push(`  Expenses recognized: ${money(c.period.expensesRecognized)}   Supplier payments (cash): ${money(c.period.supplierPayments)}`);
    l.push(`  Expense reversals: ${money(c.period.expenseReversals)}   Cancelled expenses: ${money(c.period.expensesCancelled)}`);
    l.push(`  Closing receivables: ${money(c.closing.receivables)}   Closing payables: ${money(c.closing.payables)}`);
    l.push(`  Closing cash: ${money(c.closing.cash)}   Closing unapplied: ${money(c.closing.unapplied)}`);
    l.push('');
  }
  if (snap.arrears.length) {
    l.push('Arrears ageing (period end):');
    for (const a of snap.arrears) l.push(`  ${a.currency} ${a.category}: ${money(a.amount)} (${a.count})`);
    l.push('');
  }
  if (snap.reconciliation.checks.length) {
    l.push('Reconciliation:');
    for (const c of snap.reconciliation.checks) l.push(`  [${c.status}] ${c.name} ${c.currency} diff=${money(c.difference)}`);
    l.push('');
  }
  l.push('Disclaimer: Figures are derived from authoritative invoices, verified payments,');
  l.push('allocations, the financial ledger, property expenses and arrears records. Income');
  l.push('recognition and cash receipts are distinct; expenses recognition and cash payments');
  l.push('are distinct. This statement is not a statutory tax computation or net-profit figure.');
  return l;
}

function transactionLines(snap: StatementSnapshot): string[] {
  const l: string[] = ['Transactions:'];
  const rows = snap.transactions.slice(0, 200);
  for (const t of rows) {
    l.push(`  ${t.date} ${t.category} ${t.description} | Dr ${money(t.debit)} Cr ${money(t.credit)} ${t.currency} [${t.sourceType}]`);
  }
  if (snap.transactions.length > rows.length) l.push(`  ... ${snap.transactions.length - rows.length} more (see CSV/JSON for full set)`);
  return l;
}

export function toCsv(snap: StatementSnapshot): string {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out: string[] = [];
  out.push('section,currency,label,amount,count,status');
  for (const c of snap.currencies) {
    const push = (section: string, label: string, amount: number | undefined) => out.push([section, c.currency, label, money(amount), '', ''].map(esc).join(','));
    push('opening', 'receivables', c.opening.receivables);
    push('opening', 'payables', c.opening.payables);
    push('opening', 'cash', c.opening.cash);
    push('opening', 'unapplied', c.opening.unapplied);
    push('period', 'rentInvoiced', c.period.rentInvoiced);
    push('period', 'rentReceived', c.period.rentReceived);
    push('period', 'rentAllocated', c.period.rentAllocated);
    push('period', 'unappliedChange', c.period.unappliedChange);
    push('period', 'refunds', c.period.refunds);
    push('period', 'expensesRecognized', c.period.expensesRecognized);
    push('period', 'supplierPayments', c.period.supplierPayments);
    push('period', 'expenseReversals', c.period.expenseReversals);
    push('period', 'expensesCancelled', c.period.expensesCancelled);
    push('closing', 'receivables', c.closing.receivables);
    push('closing', 'payables', c.closing.payables);
    push('closing', 'cash', c.closing.cash);
    push('closing', 'unapplied', c.closing.unapplied);
  }
  for (const a of snap.arrears) out.push(['arrears', a.currency, a.category, money(a.amount), String(a.count), ''].map(esc).join(','));
  for (const t of snap.transactions) out.push(['txn', t.currency, t.description, money(t.debit), money(t.credit), t.category].map(esc).join(','));
  return out.join('\n');
}

/** Render a minimal, valid multi-page PDF (Helvetica, text lines) as base64. */
export function toPdfBase64(snap: StatementSnapshot): string {
  const lines = [...summaryLines(snap), '', ...transactionLines(snap)].map(ascii);
  const perPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (pages.length === 0) pages.push(['']);

  const buildContent = (pageLines: string[]): string => {
    let stream = 'BT\n/F1 10 Tf\n12 TL\n40 800 Td\n';
    for (const ln of pageLines) stream += `(${ln}) Tj\nT*\n`;
    stream += 'ET';
    return stream;
  };
  return buildPdf(pages, buildContent);
}

function buildPdf(pages: string[][], buildContent: (p: string[]) => string): string {
  const objs: string[] = [];
  const push = (b: string): number => { objs.push(b); return objs.length; };
  // 1 catalog, 2 pages, 3 font
  objs.push(''); objs.push(''); objs.push('');
  const fontNum = push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 4
  const pageNums: number[] = [];
  for (const pg of pages) {
    const content = buildContent(pg);
    const cNum = push(`<< /Length ${Buffer.byteLength(content, 'ascii')} >>\nstream\n${content}\nendstream`);
    const pNum = push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontNum} 0 R >> >> /Contents ${cNum} 0 R >>`);
    pageNums.push(pNum);
  }
  objs[0] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objs[1] = `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, 'ascii').toString('base64');
}