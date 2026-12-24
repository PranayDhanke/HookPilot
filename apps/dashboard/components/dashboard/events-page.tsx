"use client";

import { useState, type FormEvent } from "react";
import { Activity, Eye, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { ApiPage } from "@/lib/api-client";
import { formatDate, requestApi } from "@/lib/api-client";
import { Modal } from "./modal";
import type { EventItem, ToastMessage } from "./types";

type EventsPageProps = {
  feed?: ApiPage<EventItem>;
  loading: boolean;
  error?: Error;
  refresh: () => Promise<unknown>;
  onLoadMore: () => Promise<void>;
  notify: (kind: ToastMessage["kind"], text: string) => void;
};

function toDateTimeLocal(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parsePayloadObject(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function EventsPage({ feed, loading, error, refresh, onLoadMore, notify }: EventsPageProps) {
  const [publishOpen, setPublishOpen] = useState(false);
  const [detail, setDetail] = useState<{ eventType: string; json: string } | null>(null);
  const [pendingId, setPendingId] = useState("");
  const [editing, setEditing] = useState<{ id: string; eventType: string; payload: string; occurredAt: string } | null>(
    null,
  );
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [morePending, setMorePending] = useState(false);

  async function openDetail(event: EventItem) {
    setPendingId(event.id);
    try {
      const payload = await requestApi<unknown>(`/api/backend/events/${event.id}`);
      setDetail({ eventType: event.eventType, json: JSON.stringify(payload, null, 2) });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load this event.");
    } finally {
      setPendingId("");
    }
  }

  async function beginEdit(event: EventItem) {
    setPendingId(event.id);
    try {
      const item = await requestApi<{ payload: Record<string, unknown>; occurredAt?: string | null }>(
        `/api/backend/events/${event.id}`,
      );
      setEditError("");
      setEditing({
        id: event.id,
        eventType: event.eventType,
        payload: JSON.stringify(item.payload, null, 2),
        occurredAt: item.occurredAt ? toDateTimeLocal(item.occurredAt) : "",
      });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load this event for editing.");
    } finally {
      setPendingId("");
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const parsed = parsePayloadObject(editing.payload);
    if (!parsed) {
      setEditError("Payload must be a JSON object.");
      return;
    }
    setEditPending(true);
    setEditError("");
    try {
      await requestApi(`/api/backend/events/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          payload: parsed,
          occurred_at: editing.occurredAt ? new Date(editing.occurredAt).toISOString() : null,
        }),
      });
      setEditing(null);
      await refresh().catch(() => undefined);
      notify("success", "Event updated.");
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Could not update the event.");
    } finally {
      setEditPending(false);
    }
  }

  async function removeEvent() {
    if (!deleteTarget) return;
    setDeletePending(true);
    try {
      await requestApi(`/api/backend/events/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await refresh().catch(() => undefined);
      notify("success", "Event deleted.");
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not delete the event.");
    } finally {
      setDeletePending(false);
    }
  }

  async function loadMore() {
    setMorePending(true);
    try {
      await onLoadMore();
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load more events.");
    } finally {
      setMorePending(false);
    }
  }

  const count = feed?.data.length ?? 0;

  return (
    <div className="page-stack">
      <div className="section-heading">
        <div>
          <h2>Accepted events</h2>
          <p>Events are stored for the active environment and fanned out to matching destinations.</p>
        </div>
        <div className="section-actions">
          <span className="count-pill">
            {count}
            {feed?.has_more ? "+" : ""} {count === 1 ? "event" : "events"}
          </span>
          <button type="button" className="button button-primary button-sm" onClick={() => setPublishOpen(true)}>
            <Plus aria-hidden="true" />
            Publish event
          </button>
        </div>
      </div>

      <section className="card table-card">
        <div className="table-scroll">
          <table aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Event type</th>
                <th scope="col">Event ID</th>
                <th scope="col">Occurred</th>
                <th scope="col">Accepted</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                [0, 1, 2].map((row) => (
                  <tr key={row} aria-hidden="true">
                    <td>
                      <span className="skeleton skeleton-short" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-wide" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-mid" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-mid" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-short" />
                    </td>
                  </tr>
                ))}

              {!loading && error && (
                <tr>
                  <td colSpan={5}>
                    <div className="table-state" role="alert">
                      <span className="empty-icon">
                        <Activity aria-hidden="true" />
                      </span>
                      <strong>Could not load events</strong>
                      <p>{error.message}</p>
                      <button
                        type="button"
                        className="button button-secondary button-sm"
                        onClick={() => void refresh().catch(() => undefined)}
                      >
                        <RefreshCw aria-hidden="true" />
                        Try again
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {!loading &&
                !error &&
                feed?.data.map((event) => {
                  const busy = pendingId === event.id;
                  return (
                    <tr key={event.id}>
                      <td>
                        <span className="row-title">
                          <span className="row-icon">
                            <Activity aria-hidden="true" />
                          </span>
                          <strong>{event.eventType}</strong>
                        </span>
                      </td>
                      <td>
                        <code className="mono-chip">{event.id}</code>
                      </td>
                      <td>{formatDate(event.occurredAt)}</td>
                      <td>{formatDate(event.createdAt)}</td>
                      <td className="cell-actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button button-ghost button-xs"
                            disabled={busy}
                            onClick={() => void openDetail(event)}
                          >
                            <Eye aria-hidden="true" />
                            View
                          </button>
                          <button
                            type="button"
                            className="button button-ghost button-xs"
                            disabled={busy}
                            onClick={() => void beginEdit(event)}
                          >
                            <Pencil aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="button button-danger-outline button-xs dest-delete"
                            disabled={busy}
                            aria-label={`Delete event ${event.eventType}`}
                            title="Delete event"
                            onClick={() => setDeleteTarget(event)}
                          >
                            <Trash2 aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {!loading && !error && count === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="table-state">
                      <span className="empty-icon">
                        <Activity aria-hidden="true" />
                      </span>
                      <strong>No events yet</strong>
                      <p>Publish a test event to see it flow through your destinations.</p>
                      <button
                        type="button"
                        className="button button-primary button-sm"
                        onClick={() => setPublishOpen(true)}
                      >
                        <Plus aria-hidden="true" />
                        Publish an event
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {feed?.has_more && (
        <div className="load-more">
          <button type="button" className="button button-secondary" disabled={morePending} onClick={() => void loadMore()}>
            {morePending ? "Loading…" : "Load more events"}
          </button>
        </div>
      )}

      {publishOpen && (
        <PublishEventDialog
          onClose={() => setPublishOpen(false)}
          onPublished={(message) => {
            setPublishOpen(false);
            void refresh().catch(() => undefined);
            notify("success", message);
          }}
        />
      )}

      {detail && (
        <Modal
          eyebrow="Event payload"
          title={detail.eventType}
          icon={<Activity aria-hidden="true" />}
          width="lg"
          onClose={() => setDetail(null)}
        >
          <pre className="json-output">{detail.json}</pre>
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setDetail(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal
          eyebrow="Edit event"
          title={editing.eventType}
          icon={<Pencil aria-hidden="true" />}
          description={
            <>
              Updating <strong>{editing.id}</strong>. Only the payload and occurrence time can change.
            </>
          }
          width="lg"
          onClose={() => {
            if (!editPending) setEditing(null);
          }}
        >
          <form className="modal-form" onSubmit={saveEdit} noValidate>
            <label className="field-label" htmlFor="edit-event-payload">
              Payload (JSON)
              <textarea
                id="edit-event-payload"
                data-autofocus
                rows={9}
                value={editing.payload}
                spellCheck={false}
                onChange={(event) => {
                  setEditing({ ...editing, payload: event.target.value });
                  setEditError("");
                }}
                aria-invalid={!!editError}
              />
            </label>
            <label className="field-label" htmlFor="edit-event-occurred-at">
              <span className="field-label-line">
                Occurred at <span className="optional-label">Optional</span>
              </span>
              <input
                id="edit-event-occurred-at"
                type="datetime-local"
                value={editing.occurredAt}
                onChange={(event) => setEditing({ ...editing, occurredAt: event.target.value })}
              />
            </label>
            {editError && (
              <p className="field-error" role="alert">
                {editError}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={editPending}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={editPending}>
                {editPending ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          eyebrow="Delete event"
          title={`Delete ${deleteTarget.eventType}?`}
          icon={<Trash2 aria-hidden="true" />}
          tone="danger"
          description="The event and its queued deliveries will be removed from this environment. This can't be undone."
          onClose={() => {
            if (!deletePending) setDeleteTarget(null);
          }}
        >
          <div className="modal-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={deletePending}
              onClick={() => setDeleteTarget(null)}
            >
              Keep event
            </button>
            <button
              type="button"
              className="button button-danger"
              disabled={deletePending}
              onClick={() => void removeEvent()}
            >
              {deletePending ? "Deleting…" : "Delete event"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PublishEventDialog({
  onClose,
  onPublished,
}: {
  onClose: () => void;
  onPublished: (message: string) => void;
}) {
  const [eventType, setEventType] = useState("");
  const [payload, setPayload] = useState("{\n  \n}");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedType = eventType.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmedType)) {
      setError("Use letters, numbers, dots, underscores, or dashes, starting with a letter or number.");
      return;
    }
    const parsed = parsePayloadObject(payload);
    if (!parsed) {
      setError("Payload must be a JSON object.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await requestApi<{ event_id: string; deliveries_created: number }>(
        "/api/backend/events/dashboard",
        { method: "POST", body: JSON.stringify({ event_type: trimmedType, payload: parsed }) },
      );
      onPublished(
        `Event accepted (${result.event_id}); ${result.deliveries_created} ${
          result.deliveries_created === 1 ? "delivery" : "deliveries"
        } queued.`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish the event.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      eyebrow="New event"
      title="Publish an event"
      icon={<Activity aria-hidden="true" />}
      description="Events are queued for every active destination subscribed to this event type."
      width="lg"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="event-type">
          Event type
          <input
            id="event-type"
            data-autofocus
            maxLength={200}
            value={eventType}
            onChange={(event) => {
              setEventType(event.target.value);
              setError("");
            }}
            placeholder="order.created"
            aria-invalid={!!error}
          />
        </label>
        <label className="field-label" htmlFor="event-payload">
          Payload (JSON)
          <textarea
            id="event-payload"
            rows={8}
            value={payload}
            spellCheck={false}
            onChange={(event) => {
              setPayload(event.target.value);
              setError("");
            }}
            aria-invalid={!!error}
          />
        </label>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={pending}>
            {pending ? "Publishing…" : "Publish event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
