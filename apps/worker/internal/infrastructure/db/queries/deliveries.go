package queries

const RequeueExpiredDeliveries = `
WITH stale AS (
    SELECT id, environment_id, event_id
    FROM deliveries
    WHERE status = 'processing'
      AND (processing_lease_until IS NULL OR processing_lease_until < now())
    ORDER BY processing_lease_until
    LIMIT 100
    FOR UPDATE SKIP LOCKED
), reset AS (
    UPDATE deliveries d
    SET status = 'queued', processing_lease_until = NULL, updated_at = now()
    FROM stale s
    WHERE d.id = s.id
    RETURNING d.id, d.environment_id, d.event_id
)
INSERT INTO outbox_events(environment_id, event_id, delivery_id, message_type, payload)
SELECT environment_id, event_id, id, 'delivery.retry.queued',
       jsonb_build_object('deliveryId', id, 'eventId', event_id)
FROM reset`

const SelectDueRetries = `
SELECT id, environment_id, event_id
FROM deliveries
WHERE status = 'retry_scheduled' AND next_attempt_at <= now()
ORDER BY next_attempt_at
LIMIT 100
FOR UPDATE SKIP LOCKED`

const MarkRetryQueued = `
UPDATE deliveries
SET status = 'queued', next_attempt_at = NULL, updated_at = now()
WHERE id = $1`

const InsertRetryOutbox = `
INSERT INTO outbox_events(environment_id, event_id, delivery_id, message_type, payload)
VALUES ($1, $2, $3, 'delivery.retry.queued',
        jsonb_build_object('deliveryId', $3, 'eventId', $2))`

const ClaimDelivery = `
UPDATE deliveries
SET status = 'processing', attempt_count = attempt_count + 1,
    last_attempt_at = now(), processing_lease_until = now() + interval '60 seconds', updated_at = now()
WHERE id = $1
  AND (status = 'queued' OR (status = 'processing' AND
       (processing_lease_until IS NULL OR processing_lease_until < now())))
RETURNING attempt_count`

const LoadDelivery = `
SELECT e.id, e.event_type, e.payload, e.created_at, e.occurred_at,
       d.url, d.signing_secret_ciphertext
FROM deliveries v
JOIN events e ON e.id = v.event_id
JOIN destinations d ON d.id = v.destination_id
WHERE v.id = $1 AND d.status = 'active' AND e.deleted_at IS NULL`

const InsertDeliveryAttempt = `
INSERT INTO delivery_attempts(
    delivery_id, attempt_number, started_at, completed_at, http_status_code,
    duration_ms, outcome, error_code, error_message, response_excerpt
)
VALUES ($1, $2, $3, now(), $4, $5, $6, NULLIF($7, ''), NULLIF($8, ''), NULLIF($9, ''))`

const MarkDeliverySucceeded = `
UPDATE deliveries
SET status = 'delivered', delivered_at = now(), next_attempt_at = NULL,
    processing_lease_until = NULL, last_error_code = NULL, last_error_message = NULL, updated_at = now()
WHERE id = $1`

const ScheduleDeliveryRetry = `
UPDATE deliveries
SET status = 'retry_scheduled', next_attempt_at = now() + ($2 * interval '1 millisecond'),
    processing_lease_until = NULL, last_error_code = $3, last_error_message = $4, updated_at = now()
WHERE id = $1`

const MarkDeliveryFailed = `
UPDATE deliveries
SET status = 'permanently_failed', next_attempt_at = NULL, processing_lease_until = NULL,
    last_error_code = $2, last_error_message = $3, updated_at = now()
WHERE id = $1`

const InsertDeadLetterOutbox = `
INSERT INTO outbox_events(environment_id, event_id, delivery_id, message_type, payload)
SELECT environment_id, event_id, id, 'delivery.dlq',
       jsonb_build_object('deliveryId', id, 'eventId', event_id, 'reason', $2)
FROM deliveries
WHERE id = $1`
