-- HookPilot PostgreSQL v1 starter schema.
-- Review and migrate incrementally; do not run blindly against an existing database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_subject TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    display_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    user_id UUID NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'developer', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE environments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    name TEXT NOT NULL CHECK (name IN ('development', 'production')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, name),
    UNIQUE (id, workspace_id)
);

CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    name TEXT NOT NULL,
    prefix TEXT NOT NULL,
    secret_hash TEXT NOT NULL,
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX api_keys_environment_idx ON api_keys(environment_id);

CREATE TABLE destinations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'disabled', 'deleted')),
    signing_secret_ciphertext TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (id, environment_id)
);

CREATE INDEX destinations_environment_status_idx
    ON destinations(environment_id, status);

CREATE TABLE destination_subscriptions (
    destination_id UUID NOT NULL REFERENCES destinations(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (destination_id, event_type)
);

CREATE TABLE events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    source TEXT,
    occurred_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    UNIQUE (id, environment_id)
);

CREATE INDEX events_environment_created_idx
    ON events(environment_id, created_at DESC, id);

CREATE INDEX events_environment_type_created_idx
    ON events(environment_id, event_type, created_at DESC);

CREATE TABLE idempotency_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    idempotency_key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    event_id UUID,
    response_status INTEGER,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    UNIQUE (environment_id, idempotency_key),
    FOREIGN KEY (event_id, environment_id)
        REFERENCES events(id, environment_id)
);

CREATE INDEX idempotency_keys_expiry_idx ON idempotency_keys(expires_at);

CREATE TABLE deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    event_id UUID NOT NULL,
    destination_id UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN (
            'queued', 'processing', 'retry_scheduled',
            'delivered', 'permanently_failed', 'cancelled'
        )),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    next_attempt_at TIMESTAMPTZ,
    last_attempt_at TIMESTAMPTZ,
    processing_lease_until TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    last_error_code TEXT,
    last_error_message TEXT,
    replay_of_delivery_id UUID REFERENCES deliveries(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (event_id, environment_id)
        REFERENCES events(id, environment_id),
    FOREIGN KEY (destination_id, environment_id)
        REFERENCES destinations(id, environment_id),
    UNIQUE (id, environment_id)
);

CREATE INDEX deliveries_environment_status_created_idx
    ON deliveries(environment_id, status, created_at DESC);

CREATE INDEX deliveries_event_idx ON deliveries(event_id);
CREATE INDEX deliveries_destination_created_idx
    ON deliveries(destination_id, created_at DESC);

CREATE INDEX deliveries_due_retry_idx
    ON deliveries(next_attempt_at)
    WHERE status = 'retry_scheduled';

CREATE INDEX deliveries_expired_processing_idx
    ON deliveries(processing_lease_until)
    WHERE status = 'processing';

CREATE TABLE delivery_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_id UUID NOT NULL REFERENCES deliveries(id),
    attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    http_status_code INTEGER,
    duration_ms INTEGER CHECK (duration_ms IS NULL OR duration_ms >= 0),
    outcome TEXT CHECK (outcome IN (
        'succeeded', 'http_error', 'timeout',
        'connection_error', 'invalid_response'
    )),
    error_code TEXT,
    error_message TEXT,
    response_excerpt TEXT,
    UNIQUE (delivery_id, attempt_number)
);

CREATE INDEX delivery_attempts_delivery_attempt_idx
    ON delivery_attempts(delivery_id, attempt_number DESC);

CREATE TABLE outbox_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    environment_id UUID NOT NULL REFERENCES environments(id),
    event_id UUID NOT NULL,
    delivery_id UUID NOT NULL,
    message_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    published_at TIMESTAMPTZ,
    locked_until TIMESTAMPTZ,
    publish_attempts INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (event_id, environment_id)
        REFERENCES events(id, environment_id),
    FOREIGN KEY (delivery_id, environment_id)
        REFERENCES deliveries(id, environment_id)
);

CREATE INDEX outbox_unpublished_idx
    ON outbox_events(created_at)
    WHERE published_at IS NULL;

CREATE TABLE delivery_replays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_delivery_id UUID NOT NULL REFERENCES deliveries(id),
    new_delivery_id UUID NOT NULL UNIQUE REFERENCES deliveries(id),
    requested_by_user_id UUID REFERENCES users(id),
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (original_delivery_id <> new_delivery_id)
);
