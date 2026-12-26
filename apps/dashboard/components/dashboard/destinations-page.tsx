"use client";

import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { Check, Copy, ListChecks, Pencil, Plus, Power, RefreshCw, Send, ShieldCheck, Trash2, Webhook, X } from "lucide-react";
import { formatDate, requestApi } from "@/lib/api-client";
import { Modal } from "./modal";
import type { Destination, DestinationFeed, ToastMessage } from "./types";

type DestinationsPageProps = {
  feed?: DestinationFeed;
  eventTypes: string[];
  eventTypesLoading: boolean;
  eventTypesError?: Error;
  loading: boolean;
  error?: Error;
  refresh: () => Promise<DestinationFeed | undefined>;
  onLoadMore: () => Promise<void>;
  notify: (kind: ToastMessage["kind"], text: string) => void;
};

function isAllowedUrl(value: string) {
  try {
    const parsed = new URL(value);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function DestinationsPage({
  feed,
  eventTypes,
  eventTypesLoading,
  eventTypesError,
  loading,
  error,
  refresh,
  onLoadMore,
  notify,
}: DestinationsPageProps) {
  const [formDialog, setFormDialog] = useState<{ mode: "create" } | { mode: "edit"; item: Destination } | null>(null);
  const [subscriptionsFor, setSubscriptionsFor] = useState<Destination | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Destination | null>(null);
  const [pendingId, setPendingId] = useState("");
  const [morePending, setMorePending] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<{ name: string; secret: string } | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);
  const [copiedUrlId, setCopiedUrlId] = useState("");

  async function toggleStatus(item: Destination) {
    const nextStatus = item.status === "active" ? "disabled" : "active";
    setPendingId(item.id);
    try {
      await requestApi(`/api/backend/destinations/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await refresh().catch(() => undefined);
      notify("success", `${item.name} ${nextStatus === "active" ? "enabled" : "disabled"}.`);
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not update destination status.");
    } finally {
      setPendingId("");
    }
  }

  async function sendTest(item: Destination) {
    setPendingId(item.id);
    try {
      const result = await requestApi<{ delivery_id: string }>(`/api/backend/destinations/${item.id}/test`, {
        method: "POST",
        body: "{}",
      });
      notify("success", `Test delivery queued (${result.delivery_id}).`);
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not queue a test delivery.");
    } finally {
      setPendingId("");
    }
  }

  async function removeDestination() {
    if (!deleteTarget) return;
    setPendingId(deleteTarget.id);
    try {
      await requestApi(`/api/backend/destinations/${deleteTarget.id}`, { method: "DELETE" });
      await refresh().catch(() => undefined);
      notify("success", `${deleteTarget.name} deleted.`);
      setDeleteTarget(null);
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not delete destination.");
    } finally {
      setPendingId("");
    }
  }

  async function copySecret() {
    if (!createdSecret) return;
    try {
      await navigator.clipboard.writeText(createdSecret.secret);
      setSecretCopied(true);
      window.setTimeout(() => setSecretCopied(false), 2200);
    } catch {
      notify("error", "Clipboard access is unavailable. Select and copy the secret manually.");
    }
  }

  async function copyUrl(item: Destination) {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedUrlId(item.id);
      window.setTimeout(() => setCopiedUrlId((current) => (current === item.id ? "" : current)), 2000);
    } catch {
      notify("error", "Clipboard access is unavailable. Select and copy the URL manually.");
    }
  }

  async function loadMore() {
    setMorePending(true);
    try {
      await onLoadMore();
    } catch (cause) {
      notify("error", cause instanceof Error ? cause.message : "Could not load more destinations.");
    } finally {
      setMorePending(false);
    }
  }

  const count = feed?.data.length ?? 0;

  return (
    <div className="page-stack">
      <div className="section-heading">
        <div>
          <h2>Endpoints</h2>
          <p>Destinations receive the events published in the active environment.</p>
        </div>
        <div className="section-actions">
          <span className="count-pill">
            {count}
            {feed?.has_more ? "+" : ""} {count === 1 ? "endpoint" : "endpoints"}
          </span>
          <button
            type="button"
            className="button button-primary button-sm"
            onClick={() => setFormDialog({ mode: "create" })}
          >
            <Plus aria-hidden="true" />
            Add destination
          </button>
        </div>
      </div>

      {createdSecret && (
        <section className="secret-banner" role="status">
          <div className="secret-banner-head">
            <span className="notice-icon">
              <ShieldCheck aria-hidden="true" />
            </span>
            <div>
              <strong>Save the signing secret for {createdSecret.name}</strong>
              <p>This secret won&apos;t be shown again. Use it to verify HookPilot signatures on your endpoint.</p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Dismiss signing secret"
              onClick={() => setCreatedSecret(null)}
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="secret-box">
            <code>{createdSecret.secret}</code>
            <button type="button" className="button button-secondary button-sm copy-button" onClick={() => void copySecret()}>
              {secretCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {secretCopied ? "Copied" : "Copy"}
            </button>
          </div>
        </section>
      )}

      {loading && (
        <div className="dest-grid" aria-hidden="true">
          {[0, 1].map((card) => (
            <div key={card} className="card dest-card">
              <span className="skeleton skeleton-wide" />
              <span className="skeleton skeleton-mid" />
              <span className="skeleton skeleton-wide" />
              <span className="skeleton skeleton-short" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <section className="card empty-state" role="alert">
          <span className="empty-icon">
            <Webhook aria-hidden="true" />
          </span>
          <strong>Could not load destinations</strong>
          <p>{error.message}</p>
          <button type="button" className="button button-secondary button-sm" onClick={() => void refresh()}>
            <RefreshCw aria-hidden="true" />
            Try again
          </button>
        </section>
      )}

      {!loading && !error && feed && feed.data.length === 0 && (
        <section className="card empty-state">
          <span className="empty-icon">
            <Webhook aria-hidden="true" />
          </span>
          <strong>No destinations yet</strong>
          <p>Add an HTTPS endpoint to start receiving the events you publish in this environment.</p>
          <button
            type="button"
            className="button button-primary button-sm"
            onClick={() => setFormDialog({ mode: "create" })}
          >
            <Plus aria-hidden="true" />
            Add your first destination
          </button>
        </section>
      )}

      {!loading && !error && feed && feed.data.length > 0 && (
        <div className="dest-grid">
          {feed.data.map((item) => {
            const busy = pendingId === item.id;
            const active = item.status === "active";
            return (
              <article key={item.id} className={`card dest-card${active ? "" : " dest-card-disabled"}`}>
                <header className="dest-card-head">
                  <div>
                    <h3>{item.name}</h3>
                    {item.description && <p className="dest-desc">{item.description}</p>}
                  </div>
                  <span className={`status-pill ${active ? "status-pill-success" : "status-pill-neutral"}`}>
                    <span className="status-dot" />
                    {active ? "Active" : "Disabled"}
                  </span>
                </header>
                <div className="dest-url">
                  <code title={item.url}>{item.url}</code>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={copiedUrlId === item.id ? "URL copied" : `Copy URL for ${item.name}`}
                    title="Copy URL"
                    onClick={() => void copyUrl(item)}
                  >
                    {copiedUrlId === item.id ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  </button>
                </div>
                <p className="dest-meta">Created {formatDate(item.createdAt)}</p>
                <div className="dest-actions">
                  <button
                    type="button"
                    className="button button-secondary button-xs"
                    disabled={busy}
                    onClick={() => void sendTest(item)}
                  >
                    <Send aria-hidden="true" />
                    Send test
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-xs"
                    disabled={busy}
                    onClick={() => setFormDialog({ mode: "edit", item })}
                  >
                    <Pencil aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-xs"
                    disabled={busy}
                    onClick={() => setSubscriptionsFor(item)}
                  >
                    <ListChecks aria-hidden="true" />
                    Events
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-xs"
                    disabled={busy}
                    onClick={() => void toggleStatus(item)}
                  >
                    <Power aria-hidden="true" />
                    {active ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    className="button button-danger-outline button-xs dest-delete"
                    disabled={busy}
                    aria-label={`Delete ${item.name}`}
                    title="Delete destination"
                    onClick={() => setDeleteTarget(item)}
                  >
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {feed?.has_more && (
        <div className="load-more">
          <button type="button" className="button button-secondary" disabled={morePending} onClick={() => void loadMore()}>
            {morePending ? "Loading…" : "Load more destinations"}
          </button>
        </div>
      )}

      {formDialog && (
        <DestinationFormDialog
          mode={formDialog.mode}
          item={formDialog.mode === "edit" ? formDialog.item : undefined}
          eventTypes={eventTypes}
          eventTypesLoading={eventTypesLoading}
          eventTypesError={eventTypesError}
          onClose={() => setFormDialog(null)}
          onCreated={(created) => {
            setFormDialog(null);
            setCreatedSecret({ name: created.name, secret: created.signingSecret });
            void refresh().catch(() => undefined);
          }}
          onUpdated={() => {
            setFormDialog(null);
            void refresh().catch(() => undefined);
          }}
          notify={notify}
        />
      )}

      {subscriptionsFor && (
        <SubscriptionsDialog
          destination={subscriptionsFor}
          eventTypes={eventTypes}
          eventTypesLoading={eventTypesLoading}
          eventTypesError={eventTypesError}
          onClose={() => setSubscriptionsFor(null)}
          notify={notify}
        />
      )}

      {deleteTarget && (
        <Modal
          eyebrow="Delete destination"
          title={`Delete ${deleteTarget.name}?`}
          icon={<Trash2 aria-hidden="true" />}
          tone="danger"
          description="Queued and future events will no longer be delivered to this endpoint. This action can't be undone."
          onClose={() => {
            if (pendingId !== deleteTarget.id) setDeleteTarget(null);
          }}
        >
          <div className="modal-actions">
            <button
              type="button"
              className="button button-secondary"
              disabled={pendingId === deleteTarget.id}
              onClick={() => setDeleteTarget(null)}
            >
              Keep destination
            </button>
            <button
              type="button"
              className="button button-danger"
              disabled={pendingId === deleteTarget.id}
              onClick={() => void removeDestination()}
            >
              {pendingId === deleteTarget.id ? "Deleting…" : "Delete destination"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function DestinationFormDialog({
  mode,
  item,
  eventTypes,
  eventTypesLoading,
  eventTypesError,
  onClose,
  onCreated,
  onUpdated,
  notify,
}: {
  mode: "create" | "edit";
  item?: Destination;
  eventTypes: string[];
  eventTypesLoading: boolean;
  eventTypesError?: Error;
  onClose: () => void;
  onCreated: (created: Destination & { signingSecret: string }) => void;
  onUpdated: () => void;
  notify: (kind: ToastMessage["kind"], text: string) => void;
}) {
  const editing = mode === "edit";
  const [name, setName] = useState(item?.name ?? "");
  const [url, setUrl] = useState(item?.url ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [selectedEventTypes, setSelectedEventTypes] = useState<string[]>([]);
  const [eventTypeInput, setEventTypeInput] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function toggleEventType(eventType: string) {
    setSelectedEventTypes((current) =>
      current.includes(eventType) ? current.filter((value) => value !== eventType) : [...current, eventType],
    );
  }

  function addEventType() {
    const eventType = eventTypeInput.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(eventType)) {
      setError("Use up to 200 letters, numbers, dots, underscores, or dashes, starting with a letter or number.");
      return;
    }
    setSelectedEventTypes((current) => current.includes(eventType) ? current : [...current, eventType]);
    setEventTypeInput("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setError("Enter a destination name.");
      return;
    }
    if (trimmedName.length > 100) {
      setError("Use 100 characters or fewer for the name.");
      return;
    }
    if (!isAllowedUrl(trimmedUrl)) {
      setError("Enter a valid HTTPS URL, like https://example.com/webhooks.");
      return;
    }
    setPending(true);
    setError("");
    try {
      if (editing && item) {
        await requestApi(`/api/backend/destinations/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ name: trimmedName, url: trimmedUrl, description: description.trim() || null }),
        });
        onUpdated();
        notify("success", "Destination updated.");
      } else {
        const created = await requestApi<Destination & { signingSecret: string }>("/api/backend/destinations", {
          method: "POST",
          body: JSON.stringify({
            name: trimmedName,
            url: trimmedUrl,
            description: description.trim() || undefined,
            event_types: selectedEventTypes,
          }),
        });
        onCreated(created);
        notify("success", "Destination created.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this destination.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      eyebrow={editing ? "Edit destination" : "New destination"}
      title={editing ? `Edit ${item?.name ?? "destination"}` : "Add a destination"}
      icon={editing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
      description={
        editing
          ? "Update where this endpoint points and how it's described."
          : "HookPilot sends matching events to this HTTPS endpoint."
      }
      width="lg"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          <label className="field-label" htmlFor="destination-name">
            Name
            <input
              id="destination-name"
              data-autofocus
              maxLength={100}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError("");
              }}
              placeholder="Inventory service"
              aria-invalid={!!error}
            />
          </label>
          <label className="field-label" htmlFor="destination-url">
            HTTPS URL
            <input
              id="destination-url"
              type="url"
              maxLength={2048}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setError("");
              }}
              placeholder="https://example.com/webhooks"
              aria-invalid={!!error}
            />
          </label>
        </div>
        <label className="field-label" htmlFor="destination-description">
          <span className="field-label-line">
            Description <span className="optional-label">Optional</span>
          </span>
          <input
            id="destination-description"
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What this endpoint is used for"
          />
        </label>

        {!editing && (
          <fieldset className="event-type-options">
            <legend>Listen for events</legend>
            {eventTypesLoading && <p className="fieldset-note">Loading event types…</p>}
            {!eventTypesLoading && eventTypesError && (
              <p className="fieldset-note fieldset-error" role="alert">
                Could not load event types: {eventTypesError.message}
              </p>
            )}
            <div className="event-type-entry">
              <input
                aria-label="Add event type subscription"
                maxLength={200}
                value={eventTypeInput}
                onChange={(event) => setEventTypeInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addEventType();
                  }
                }}
                placeholder="e.g. simulation.ping"
              />
              <button type="button" className="button button-secondary" onClick={addEventType}>
                Add event type
              </button>
            </div>
            {!eventTypesLoading &&
              !eventTypesError &&
              eventTypes.map((eventType) => (
                <label key={eventType} className="check-option">
                  <input
                    type="checkbox"
                    checked={selectedEventTypes.includes(eventType)}
                    onChange={() => toggleEventType(eventType)}
                  />
                  <span>{eventType}</span>
                </label>
              ))}
          </fieldset>
        )}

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
            {pending ? "Saving…" : editing ? "Save changes" : "Create destination"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SubscriptionsDialog({
  destination,
  eventTypes,
  eventTypesLoading,
  eventTypesError,
  onClose,
  notify,
}: {
  destination: Destination;
  eventTypes: string[];
  eventTypesLoading: boolean;
  eventTypesError?: Error;
  onClose: () => void;
  notify: (kind: ToastMessage["kind"], text: string) => void;
}) {
  const {
    data,
    error: loadError,
    isLoading,
    mutate,
  } = useSWR<{ event_types: string[] }>(
    `/api/backend/destinations/${destination.id}/subscriptions`,
    requestApi,
  );
  const [selected, setSelected] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [eventTypeInput, setEventTypeInput] = useState("");
  const current = selected ?? data?.event_types ?? [];

  function toggle(eventType: string) {
    setSelected((previous) => {
      const base = previous ?? data?.event_types ?? [];
      return base.includes(eventType) ? base.filter((value) => value !== eventType) : [...base, eventType];
    });
  }

  function addEventType() {
    const eventType = eventTypeInput.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(eventType)) {
      setError("Use up to 200 letters, numbers, dots, underscores, or dashes, starting with a letter or number.");
      return;
    }
    setSelected((previous) => {
      const base = previous ?? data?.event_types ?? [];
      return base.includes(eventType) ? base : [...base, eventType];
    });
    setEventTypeInput("");
    setError("");
  }

  async function save() {
    setPending(true);
    setError("");
    try {
      await requestApi(`/api/backend/destinations/${destination.id}/subscriptions`, {
        method: "PUT",
        body: JSON.stringify({ event_types: current }),
      });
      notify("success", "Event subscriptions updated.");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update subscriptions.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      eyebrow="Subscriptions"
      title={`Events for ${destination.name}`}
      icon={<ListChecks aria-hidden="true" />}
      description="Choose which event types this destination receives. Leave everything unchecked to receive none."
      width="lg"
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <div className="modal-form">
        <fieldset className="event-type-options">
          <legend className="sr-only">Event types</legend>
          {isLoading && <p className="fieldset-note">Loading subscriptions…</p>}
          {!isLoading && loadError && (
            <p className="fieldset-note fieldset-error" role="alert">
              Could not load subscriptions: {loadError.message}{" "}
              <button type="button" className="text-link" onClick={() => void mutate()}>
                Try again
              </button>
            </p>
          )}
          {!isLoading && eventTypesLoading && <p className="fieldset-note">Loading event types…</p>}
          {!isLoading && !eventTypesLoading && eventTypesError && (
            <p className="fieldset-note fieldset-error" role="alert">
              Could not load event types: {eventTypesError.message}
            </p>
          )}
          {!isLoading && !loadError && (
            <div className="event-type-entry">
              <input
                aria-label="Add event type subscription"
                maxLength={200}
                value={eventTypeInput}
                onChange={(event) => setEventTypeInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addEventType();
                  }
                }}
                placeholder="e.g. simulation.ping"
              />
              <button type="button" className="button button-secondary" onClick={addEventType}>
                Add event type
              </button>
            </div>
          )}
          {!isLoading &&
            !loadError &&
            eventTypes.map((eventType) => (
              <label key={eventType} className="check-option">
                <input type="checkbox" checked={current.includes(eventType)} onChange={() => toggle(eventType)} />
                <span>{eventType}</span>
              </label>
            ))}
        </fieldset>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={pending || isLoading || !!loadError || !!eventTypesError}
            onClick={() => void save()}
          >
            {pending ? "Saving…" : "Save subscriptions"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
