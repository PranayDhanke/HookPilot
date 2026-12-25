-- A worker can recover deliveries left processing after a crash.
ALTER TABLE deliveries
    ADD COLUMN IF NOT EXISTS processing_lease_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS deliveries_expired_processing_idx
    ON deliveries(processing_lease_until)
    WHERE status = 'processing';
