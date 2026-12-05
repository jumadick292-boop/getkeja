-- Add private evidence metadata for Cleaning operations.
ALTER TABLE cleaning_attachments
    ALTER COLUMN document_id SET DEFAULT gen_random_uuid();

ALTER TABLE cleaning_attachments
    ADD COLUMN IF NOT EXISTS storage_key TEXT,
    ADD COLUMN IF NOT EXISTS original_file_name TEXT,
    ADD COLUMN IF NOT EXISTS mime_type TEXT,
    ADD COLUMN IF NOT EXISTS byte_size INTEGER,
    ADD COLUMN IF NOT EXISTS sha256 VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cleaning_attachment_duplicate
    ON cleaning_attachments (job_id, sha256, kind)
    WHERE sha256 IS NOT NULL;
