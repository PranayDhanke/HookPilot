"use client";

import { useState, type FormEvent } from "react";
import { History, RefreshCw, RotateCcw, Send } from "lucide-react";
import type { ApiPage } from "@/lib/api-client";
import { formatDate, requestApi } from "@/lib/api-client";
import { Modal } from "./modal";
import type { DeliveryItem, ToastMessage } from "./types";

type DeliveriesPageProps = {
  feed?: ApiPage<DeliveryItem>;
  loading: boolean;
  error?: Error;
  refresh: () => Promise<unknown>;
  onLoadMore: () => Promise<void>;
  notify: (kind: ToastMessage["kind"], text: string) => void;
};

function statusTone(status: string): "success" | "danger" | "neutral" {
  const normalized = status.toLowerCase();
  if (["delivered", "success", "succeeded", "sent"].includes(normalized)) return "success";
  if (["permanently_failed", "failed", "dead", "error"].includes(normalized)) return "danger";
  return "neutral";
}

function statusLabel(status: string) {
  const normalized = status.replace(/[_-]+/g, " ").trim().toLowerCase();
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function DeliveriesPage({ feed, loading, error, refresh, onLoadMore, notify }: DeliveriesPageProps) {
  const [attempts, setAttempts] = useState<{ eventType: string; json: string; empty: boolean } | null>(null);
  const [attemptsPendingId, setAttemptsPendingId] = useState("");
  const [replayTarget, setReplayTarget] = useState<DeliveryItem | null>(null);
  const [replayReason, setReplayReason] = useState("");
  const [replayError, setReplayError] = useState("");
  const [replayPending, setReplayPending] = useState(false);
  const [morePending, setMorePending] = useState(false);

  async function showAttempts(item: DeliveryItem) {
    setAttemptsPendingId(item.id);
    try {
      const records = await requestApi<unknown[]>(`/api/backend/deliveries/${item.id}/attempts`);
      setAttempts({ eventType: item.eventType, json: JSON.stringify(records, null, 2), empty: records.length === 0 });
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load delivery attempts.");
    } finally {
      setAttemptsPendingId("");
    }
  }

  async function submitReplay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!replayTarget) return;
    setReplayPending(true);
    setReplayError("");
    try {
      const reason = replayReason.trim();
      await requestApi(`/api/backend/deliveries/${replayTarget.id}/replay`, {
        method: "POST",
        body: JSON.stringify(reason ? { reason } : {}),
      });
      setReplayTarget(null);
      await refresh().catch(() => undefined);
      notify("success", "Replay queued as a new delivery.");
    } catch (cause) {
      setReplayError(cause instanceof Error ? cause.message : "Could not replay this delivery.");
    } finally {
      setReplayPending(false);
    }
  }

  async function loadMore() {
    setMorePending(true);
    try {
      await onLoadMore();
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load more deliveries.");
    } finally {
      setMorePending(false);
    }
  }

  const count = feed?.data.length ?? 0;

  return (
    <div className="page-stack">
      <div className="section-heading">
        <div>
          <h2>Delivery log</h2>
          <p>Each event creates one delivery per subscribed destination. Replay queues a fresh delivery.</p>
        </div>
        <span className="count-pill">
          {count}
          {feed?.has_more ? "+" : ""} {count === 1 ? "delivery" : "deliveries"}
        </span>
      </div>

      <section className="card table-card">
        <div className="table-scroll">
          <table aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Destination</th>
                <th scope="col">Status</th>
                <th scope="col">Attempts</th>
                <th scope="col">Created</th>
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
                      <span className="skeleton skeleton-wide" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-mid" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-short" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-short" />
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
                  <td colSpan={6}>
                    <div className="table-state" role="alert">
                      <span className="empty-icon">
                        <Send aria-hidden="true" />
                      </span>
                      <strong>Could not load deliveries</strong>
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
                feed?.data.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span className="row-title">
                        <span className="row-icon">
                          <Send aria-hidden="true" />
                        </span>
                        <span>
                          <strong>{item.eventType}</strong>
                          <code className="mono-chip">{item.eventId.slice(0, 8)}…</code>
                        </span>
                      </span>
                    </td>
                    <td>{item.destinationName}</td>
                    <td>
                      <span className={`status-pill status-pill-${statusTone(item.status)}`}>
                        <span className="status-dot" />
                        {statusLabel(item.status)}
                      </span>
                    </td>
                    <td>{item.attemptCount}</td>
                    <td>{formatDate(item.createdAt)}</td>
                    <td className="cell-actions">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="button button-ghost button-xs"
                          disabled={attemptsPendingId === item.id}
                          onClick={() => void showAttempts(item)}
                        >
                          <History aria-hidden="true" />
                          Attempts
                        </button>
                        <button
                          type="button"
                          className="button button-secondary button-xs"
                          onClick={() => {
                            setReplayReason("");
                            setReplayError("");
                            setReplayTarget(item);
                          }}
                        >
                          <RotateCcw aria-hidden="true" />
                          Replay
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {!loading && !error && count === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="table-state">
                      <span className="empty-icon">
                        <Send aria-hidden="true" />
                      </span>
                      <strong>No deliveries yet</strong>
                      <p>Publish an event from the Events page to create deliveries for your destinations.</p>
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
            {morePending ? "Loading…" : "Load more deliveries"}
          </button>
        </div>
      )}

      {attempts && (
        <Modal
          eyebrow="Attempt history"
          title={`Attempts for ${attempts.eventType}`}
          icon={<History aria-hidden="true" />}
          width="lg"
          onClose={() => setAttempts(null)}
        >
          {attempts.empty ? (
            <p className="fieldset-note">No attempts have been recorded for this delivery yet.</p>
          ) : (
            <pre className="json-output">{attempts.json}</pre>
          )}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={() => setAttempts(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}

      {replayTarget && (
        <Modal
          eyebrow="Replay delivery"
          title={`Replay ${replayTarget.eventType}?`}
          icon={<RotateCcw aria-hidden="true" />}
          description={
            <>
              A new delivery will be queued for <strong>{replayTarget.destinationName}</strong>. The original
              delivery record stays unchanged.
            </>
          }
          onClose={() => {
            if (!replayPending) setReplayTarget(null);
          }}
        >
          <form className="modal-form" onSubmit={submitReplay} noValidate>
            <label className="field-label" htmlFor="replay-reason">
              <span className="field-label-line">
                Reason <span className="optional-label">Optional</span>
              </span>
              <input
                id="replay-reason"
                data-autofocus
                maxLength={500}
                value={replayReason}
                onChange={(event) => {
                  setReplayReason(event.target.value);
                  setReplayError("");
                }}
                placeholder="e.g. Endpoint timeout resolved"
                aria-invalid={!!replayError}
              />
            </label>
            {replayError && (
              <p className="field-error" role="alert">
                {replayError}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={replayPending}
                onClick={() => setReplayTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={replayPending}>
                {replayPending ? "Queueing…" : "Queue replay"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
