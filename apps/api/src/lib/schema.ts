import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// Keep these PostgreSQL table definitions aligned with docs/schema.sql.
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const generatedId = () => uuid("id").primaryKey().defaultRandom();

export const users = pgTable("users", {
  id: generatedId(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const workspaces = pgTable("workspaces", {
  id: generatedId(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    check(
      "workspace_members_role_check",
      sql`${table.role} IN ('owner', 'admin', 'developer', 'viewer')`,
    ),
  ],
);

export const environments = pgTable(
  "environments",
  {
    id: generatedId(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    unique("environments_workspace_id_name_unique").on(
      table.workspaceId,
      table.name,
    ),
    unique("environments_id_workspace_id_unique").on(
      table.id,
      table.workspaceId,
    ),
    check(
      "environments_name_check",
      sql`${table.name} IN ('development', 'production')`,
    ),
  ],
);

export const apiKeys = pgTable(
  "api_keys",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    secretHash: text("secret_hash").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [index("api_keys_environment_idx").on(table.environmentId)],
);

export const destinations = pgTable(
  "destinations",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    name: text("name").notNull(),
    url: text("url").notNull(),
    description: text("description"),
    status: text("status").notNull().default("active"),
    signingSecretCiphertext: text("signing_secret_ciphertext").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("destinations_environment_status_idx").on(
      table.environmentId,
      table.status,
    ),
    unique("destinations_id_environment_id_unique").on(
      table.id,
      table.environmentId,
    ),
    check(
      "destinations_status_check",
      sql`${table.status} IN ('active', 'disabled', 'deleted')`,
    ),
  ],
);

export const destinationSubscriptions = pgTable(
  "destination_subscriptions",
  {
    destinationId: uuid("destination_id")
      .notNull()
      .references(() => destinations.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.destinationId, table.eventType] })],
);

export const events = pgTable(
  "events",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    source: text("source"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    createdAt: createdAt(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    unique("events_id_environment_id_unique").on(table.id, table.environmentId),
    index("events_environment_created_idx").on(
      table.environmentId,
      table.createdAt.desc(),
      table.id,
    ),
    index("events_environment_type_created_idx").on(
      table.environmentId,
      table.eventType,
      table.createdAt.desc(),
    ),
  ],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    eventId: uuid("event_id"),
    responseStatus: integer("response_status"),
    responseBody: jsonb("response_body"),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("idempotency_keys_environment_id_idempotency_key_unique").on(
      table.environmentId,
      table.idempotencyKey,
    ),
    foreignKey({
      columns: [table.eventId, table.environmentId],
      foreignColumns: [events.id, events.environmentId],
    }),
    index("idempotency_keys_expiry_idx").on(table.expiresAt),
  ],
);

export const deliveries = pgTable(
  "deliveries",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    eventId: uuid("event_id").notNull(),
    destinationId: uuid("destination_id").notNull(),
    status: text("status").notNull().default("queued"),
    attemptCount: integer("attempt_count").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    processingLeaseUntil: timestamp("processing_lease_until", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    lastErrorCode: text("last_error_code"),
    lastErrorMessage: text("last_error_message"),
    replayOfDeliveryId: uuid("replay_of_delivery_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.eventId, table.environmentId],
      foreignColumns: [events.id, events.environmentId],
    }),
    foreignKey({
      columns: [table.destinationId, table.environmentId],
      foreignColumns: [destinations.id, destinations.environmentId],
    }),
    foreignKey({
      columns: [table.replayOfDeliveryId],
      foreignColumns: [table.id],
    }),
    unique("deliveries_id_environment_id_unique").on(
      table.id,
      table.environmentId,
    ),
    check(
      "deliveries_status_check",
      sql`${table.status} IN ('queued', 'processing', 'retry_scheduled', 'delivered', 'permanently_failed', 'cancelled')`,
    ),
    check("deliveries_attempt_count_check", sql`${table.attemptCount} >= 0`),
    index("deliveries_environment_status_created_idx").on(
      table.environmentId,
      table.status,
      table.createdAt.desc(),
    ),
    index("deliveries_event_idx").on(table.eventId),
    index("deliveries_destination_created_idx").on(
      table.destinationId,
      table.createdAt.desc(),
    ),
    index("deliveries_due_retry_idx")
      .on(table.nextAttemptAt)
      .where(sql`${table.status} = 'retry_scheduled'`),
    index("deliveries_expired_processing_idx")
      .on(table.processingLeaseUntil)
      .where(sql`${table.status} = 'processing'`),
  ],
);

export const deliveryAttempts = pgTable(
  "delivery_attempts",
  {
    id: generatedId(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id),
    attemptNumber: integer("attempt_number").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    httpStatusCode: integer("http_status_code"),
    durationMs: integer("duration_ms"),
    outcome: text("outcome"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    responseExcerpt: text("response_excerpt"),
  },
  (table) => [
    unique("delivery_attempts_delivery_id_attempt_number_unique").on(
      table.deliveryId,
      table.attemptNumber,
    ),
    check(
      "delivery_attempts_attempt_number_check",
      sql`${table.attemptNumber} > 0`,
    ),
    check(
      "delivery_attempts_duration_ms_check",
      sql`${table.durationMs} IS NULL OR ${table.durationMs} >= 0`,
    ),
    check(
      "delivery_attempts_outcome_check",
      sql`${table.outcome} IS NULL OR ${table.outcome} IN ('succeeded', 'http_error', 'timeout', 'connection_error', 'invalid_response')`,
    ),
    index("delivery_attempts_delivery_attempt_idx").on(
      table.deliveryId,
      table.attemptNumber.desc(),
    ),
  ],
);

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: generatedId(),
    environmentId: uuid("environment_id")
      .notNull()
      .references(() => environments.id),
    eventId: uuid("event_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    messageType: text("message_type").notNull(),
    payload: jsonb("payload").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    publishAttempts: integer("publish_attempts").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.eventId, table.environmentId],
      foreignColumns: [events.id, events.environmentId],
    }),
    foreignKey({
      columns: [table.deliveryId, table.environmentId],
      foreignColumns: [deliveries.id, deliveries.environmentId],
    }),
    index("outbox_unpublished_idx")
      .on(table.createdAt)
      .where(sql`${table.publishedAt} IS NULL`),
  ],
);

export const deliveryReplays = pgTable(
  "delivery_replays",
  {
    id: generatedId(),
    originalDeliveryId: uuid("original_delivery_id")
      .notNull()
      .references(() => deliveries.id),
    newDeliveryId: uuid("new_delivery_id")
      .notNull()
      .unique()
      .references(() => deliveries.id),
    requestedByUserId: uuid("requested_by_user_id").references(() => users.id),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "delivery_replays_distinct_deliveries_check",
      sql`${table.originalDeliveryId} <> ${table.newDeliveryId}`,
    ),
  ],
);
