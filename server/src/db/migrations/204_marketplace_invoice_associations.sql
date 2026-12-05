-- Migration: 204_marketplace_invoice_associations
-- Description: Add generic marketplace invoice/request/quotation associations
--              for accepted service quotations. No payout or commission model.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS marketplace_request_id UUID REFERENCES service_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS marketplace_provider_profile_id UUID REFERENCES specialized_profiles(id) ON DELETE SET NULL;

ALTER TABLE payment_transactions
  ADD COLUMN IF NOT EXISTS marketplace_request_id UUID REFERENCES service_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS marketplace_provider_profile_id UUID REFERENCES specialized_profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_marketplace_invoices_request_quotation
  ON invoices (marketplace_request_id, quotation_id)
  WHERE marketplace_request_id IS NOT NULL AND quotation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_invoices_customer
  ON invoices (customer_user_id, created_at DESC)
  WHERE customer_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_marketplace_payments_request
  ON payment_transactions (marketplace_request_id)
  WHERE marketplace_request_id IS NOT NULL;
