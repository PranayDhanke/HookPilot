package queries

const ClaimOutboxBatch = `
WITH picked AS (
    SELECT id, message_type
    FROM outbox_events
    WHERE published_at IS NULL AND (locked_until IS NULL OR locked_until < now())
    ORDER BY created_at
    LIMIT 100
    FOR UPDATE SKIP LOCKED
)
UPDATE outbox_events o
SET locked_until = now() + interval '60 seconds',
    publish_attempts = publish_attempts + 1
FROM picked p
WHERE o.id = p.id
RETURNING o.id, o.delivery_id, p.message_type`

const DelayOutbox = `
UPDATE outbox_events
SET locked_until = now() + ($2 * interval '1 millisecond')
WHERE id = $1`

const MarkOutboxPublished = `
UPDATE outbox_events
SET published_at = now(), locked_until = NULL
WHERE id = $1`
