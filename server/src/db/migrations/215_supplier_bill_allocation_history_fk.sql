-- The allocation audit row is written by the allocation's BEFORE INSERT
-- trigger, so defer its foreign key until that insert has completed.
ALTER TABLE utility_supplier_bill_allocation_history
    DROP CONSTRAINT IF EXISTS utility_supplier_bill_allocation_history_allocation_id_fkey;

ALTER TABLE utility_supplier_bill_allocation_history
    ADD CONSTRAINT utility_supplier_bill_allocation_history_allocation_id_fkey
    FOREIGN KEY (allocation_id)
    REFERENCES utility_supplier_bill_allocations(id)
    ON DELETE RESTRICT
    DEFERRABLE INITIALLY DEFERRED;
