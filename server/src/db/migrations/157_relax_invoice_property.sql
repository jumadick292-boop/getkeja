-- Task 14.19 — moving invoices have no property; relax NOT NULL (additive).
ALTER TABLE invoices ALTER COLUMN property_id DROP NOT NULL;