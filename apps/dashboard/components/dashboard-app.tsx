"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  FileKey2,
  Globe2,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Webhook,
  X,
} from "lucide-react";
import { AuthScreen } from "@/components/auth-screen";
import { formatDate, requestApi, requestApiPage } from "@/lib/api-client";
import type { DashboardContext, Environment } from "@/lib/session";

type PageName = "overview" | "keys" | "workspaces" | "destinations" | "events" | "deliveries";
type Destination = { id: string; name: string; url: string; description: string | null; status: string; createdAt: string; updatedAt: string };
type DestinationFeed = { data: Destination[]; has_more: boolean; next_cursor: string | null };
type EventItem = { id: string; eventType: string; createdAt: string; occurredAt?: string | null };
type DeliveryItem = { id: string; eventId: string; eventType: string; destinationName: string; status: string; attemptCount: number; createdAt: string };
type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string | null;
};
type CreatedKey = ApiKey & { secret: string; environment: string };
type ToastMessage = { kind: "success" | "error"; text: string };

const navItems: {
  id: PageName;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "keys", label: "API keys", icon: FileKey2 },
  { id: "workspaces", label: "Workspaces", icon: Users },
  { id: "destinations", label: "Destinations", icon: Webhook },
  { id: "events", label: "Events", icon: Activity },
  { id: "deliveries", label: "Deliveries", icon: ArrowDown },
];
const titles: Record<PageName, { title: string; description: string }> = {
  overview: {
    title: "Overview",
    description: "A clear view of your HookPilot workspace.",
  },
  keys: {
    title: "API keys",
    description: "Create and manage credentials for your integrations.",
  },
  workspaces: {
    title: "Workspace settings",
    description: "Switch workspaces and manage available environments.",
  },
  destinations: {
    title: "Destinations",
    description: "Manage the endpoints that receive your webhook events.",
  },
  events: { title: "Events", description: "Events accepted for the active environment." },
  deliveries: { title: "Deliveries", description: "Track destination delivery attempts and replay failed requests." },
};

export function DashboardApp({
  initialSession,
}: {
  initialSession: DashboardContext | null;
}) {
  const router = useRouter();
  if (!initialSession)
    return <AuthScreen onAuthenticated={() => router.refresh()} />;
  return <AuthenticatedDashboard initialSession={initialSession} />;
}

function AuthenticatedDashboard({
  initialSession,
}: {
  initialSession: DashboardContext;
}) {
  const router = useRouter();
  const [page, setPage] = useState<PageName>("overview");
  const [context, setContext] = useState(initialSession);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [environmentPending, setEnvironmentPending] = useState(false);
  const [workspacePending, setWorkspacePending] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [revokeKey, setRevokeKey] = useState<ApiKey | null>(null);
  const [createdKey, setCreatedKey] = useState<CreatedKey | null>(null);
  const [keyName, setKeyName] = useState("");
  const [keyNameError, setKeyNameError] = useState("");
  const [keyActionPending, setKeyActionPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const currentEnvironment =
    context.activeEnvironment ??
    context.environments.find((item) => item.name === "development") ??
    context.environments[0] ??
    null;
  const {
    data: keys,
    error: keysError,
    isLoading: keysLoading,
    mutate: refreshKeys,
  } = useSWR<ApiKey[]>(
    page === "keys" ? "/api/backend/api-keys" : null,
    requestApi,
  );
  const { data: destinations, error: destinationsError, isLoading: destinationsLoading, mutate: refreshDestinations } = useSWR<DestinationFeed>(
    page === "destinations" ? "/api/backend/destinations?limit=50" : null, (url: string) => requestApiPage<Destination>(url),
  );
  const { data: eventTypes, error: eventTypesError, isLoading: eventTypesLoading } = useSWR<string[]>(page === "destinations" ? "/api/backend/event-types" : null, requestApi);
  const { data: events, error: eventsError, isLoading: eventsLoading, mutate: refreshEvents } = useSWR(page === "events" ? "/api/backend/events?limit=50" : null, (url: string) => requestApiPage<EventItem>(url));
  const { data: deliveries, error: deliveriesError, isLoading: deliveriesLoading, mutate: refreshDeliveries } = useSWR(page === "deliveries" ? "/api/backend/deliveries?limit=50" : null, (url: string) => requestApiPage<DeliveryItem>(url));

  function notify(kind: ToastMessage["kind"], text: string) {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 4200);
  }

  async function changeWorkspace(workspaceId: string) {
    if (
      !workspaceId ||
      workspaceId === context.workspace?.id ||
      workspacePending
    )
      return;
    setWorkspacePending(true);
    try {
      const result = await requestApi<{
        workspace: NonNullable<DashboardContext["workspace"]>;
        role?: string;
        environments: Environment[];
        activeEnvironment?: Environment | null;
      }>(
        "/api/backend/workspaces/active",
        {
          method: "PUT",
          body: JSON.stringify({ workspaceId }),
        },
      );
      setContext((previous) => ({ ...previous, ...result }));
      setWorkspaceMenuOpen(false);
      await refreshKeys();
      notify("success", `Switched to ${result.workspace.name}.`);
    } catch (error) {
      notify(
        "error",
        error instanceof Error ? error.message : "Could not switch workspace.",
      );
    } finally {
      setWorkspacePending(false);
    }
  }

  async function changeEnvironment(environmentId: string) {
    if (!environmentId || environmentId === currentEnvironment?.id) return;
    setEnvironmentPending(true);
    try {
      const result = await requestApi<{ activeEnvironment: Environment }>(
        "/api/backend/environment/change",
        {
          method: "PUT",
          body: JSON.stringify({ environmentId }),
        },
      );
      setContext((previous) => ({
        ...previous,
        activeEnvironment: result.activeEnvironment,
      }));
      await refreshKeys();
      notify(
        "success",
        `Environment changed to ${result.activeEnvironment.name}.`,
      );
    } catch (error) {
      notify(
        "error",
        error instanceof Error
          ? error.message
          : "Could not change environment.",
      );
    } finally {
      setEnvironmentPending(false);
    }
  }

  async function createApiKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = keyName.trim();
    if (!name) {
      setKeyNameError("Enter a name for this key.");
      return;
    }
    if (name.length > 100) {
      setKeyNameError("Use 100 characters or fewer.");
      return;
    }
    setKeyActionPending(true);
    setKeyNameError("");
    try {
      const result = await requestApi<CreatedKey>("/api/backend/api-keys", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setCreatedKey(result);
      setCreateOpen(false);
      setKeyName("");
      await refreshKeys();
    } catch (error) {
      setKeyNameError(
        error instanceof Error ? error.message : "Could not create this key.",
      );
    } finally {
      setKeyActionPending(false);
    }
  }

  async function revokeApiKey() {
    if (!revokeKey) return;
    setKeyActionPending(true);
    try {
      await requestApi<{ id: string; revoked: boolean }>(
        `/api/backend/api-keys/${encodeURIComponent(revokeKey.id)}/revoke`,
        { method: "POST", body: "{}" },
      );
      await refreshKeys();
      notify("success", `${revokeKey.name} has been revoked.`);
      setRevokeKey(null);
    } catch (error) {
      notify(
        "error",
        error instanceof Error ? error.message : "Could not revoke this key.",
      );
    } finally {
      setKeyActionPending(false);
    }
  }

  async function copySecret() {
    if (!createdKey) return;
    try {
      await navigator.clipboard.writeText(createdKey.secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      notify(
        "error",
        "Clipboard access is unavailable. Select and copy the key manually.",
      );
    }
  }

  async function signOut() {
    try {
      await fetch("/api/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
      router.refresh();
    } catch {
      notify("error", "Could not end this session. Please try again.");
    }
  }

  const userName =
    context.user.displayName?.trim() ||
    context.user.email.split("@")[0] ||
    "Developer";
  const initials = userName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="dashboard-layout">
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <a
          className="brand-lockup sidebar-brand"
          href="#overview"
          onClick={(event) => {
            event.preventDefault();
            setPage("overview");
            setMobileNavOpen(false);
          }}
        >
          <span className="brand-mark">
            <Webhook aria-hidden="true" />
          </span>
          <span>hookpilot</span>
          <span className="brand-beta">BETA</span>
        </a>

        <div className="workspace-switcher-wrap">
          <button
            type="button"
            className="workspace-switcher"
            aria-expanded={workspaceMenuOpen}
            onClick={() => setWorkspaceMenuOpen((open) => !open)}
          >
            <span className="workspace-glyph">
              {(context.workspace?.name ?? "W").slice(0, 1).toUpperCase()}
            </span>
            <span className="workspace-switcher-copy">
              <strong>{context.workspace?.name ?? "Your workspace"}</strong>
              <small>{context.role ?? "Member"} workspace</small>
            </span>
            <ChevronDown
              className={workspaceMenuOpen ? "rotated" : ""}
              aria-hidden="true"
            />
          </button>
          {workspaceMenuOpen && (
            <div
              className="workspace-menu"
              role="group"
              aria-label="Workspace memberships"
            >
              <p className="menu-eyebrow">YOUR WORKSPACES</p>
              {(context.memberships?.length
                ? context.memberships
                : context.workspace
                  ? [{ workspace: context.workspace, role: context.role }]
                  : []
              ).map((membership) => {
                const active =
                  membership.workspace.id === context.workspace?.id;
                return (
                  <button
                    key={membership.workspace.id}
                    type="button"
                    className="workspace-option"
                    disabled={workspacePending || active}
                    aria-current={active ? "true" : undefined}
                    onClick={() => changeWorkspace(membership.workspace.id)}
                  >
                    <span className="workspace-glyph small">
                      {membership.workspace.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <strong>{membership.workspace.name}</strong>
                      <small>
                        {membership.role ?? "Member"}
                        {active
                          ? " · Current"
                          : workspacePending
                            ? " · Switching…"
                            : ""}
                      </small>
                    </span>
                    {active && <Check aria-hidden="true" />}
                  </button>
                );
              })}
              {workspacePending && (
                <p className="menu-note" role="status">
                  Updating workspace context…
                </p>
              )}
            </div>
          )}
        </div>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              className={`nav-item ${page === id ? "nav-active" : ""}`}
              aria-current={page === id ? "page" : undefined}
              onClick={() => {
                setPage(id);
                setMobileNavOpen(false);
              }}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
              {id === "destinations" && (
                <span className="nav-soon" aria-label="API unavailable">
                  —
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-status">
            <span className="status-pulse" />
            <span>
              <strong>Session active</strong>
              <small>Signed-in account</small>
            </span>
          </div>
          <button
            type="button"
            className="nav-item support-link"
            onClick={() => setPage("workspaces")}
          >
            <CircleHelp aria-hidden="true" />
            <span>Help &amp; settings</span>
          </button>
          <div className="profile-row">
            <span className="avatar">{initials}</span>
            <span className="profile-copy">
              <strong>{userName}</strong>
              <small>{context.user.email}</small>
            </span>
            <button
              type="button"
              className="icon-button signout-button"
              aria-label="Sign out"
              title="Sign out"
              onClick={signOut}
            >
              <LogOut aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <main className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="icon-button mobile-menu-button"
            aria-label="Open navigation"
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{titles[page].title}</strong>
          </div>
          <div className="topbar-right">
            <label className="environment-select-wrap">
              <Globe2 aria-hidden="true" />
              <span className="sr-only">Active environment</span>
              <select
                value={currentEnvironment?.id ?? ""}
                disabled={
                  environmentPending || context.environments.length === 0
                }
                onChange={(event) => changeEnvironment(event.target.value)}
                aria-label="Active environment"
              >
                {context.environments.length === 0 && (
                  <option value="">No environment</option>
                )}
                {context.environments.map((environment) => (
                  <option key={environment.id} value={environment.id}>
                    {environment.name}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
            <span className="topbar-divider" />
            <button
              type="button"
              className="topbar-icon"
              aria-label="Notifications"
              title="No new notifications"
            >
              <Bell aria-hidden="true" />
              <span className="notification-dot" />
            </button>
            <span className="avatar top-avatar" title={context.user.email}>
              {initials}
            </span>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading-row">
            <div>
              <p className="eyebrow">
                {context.workspace?.name ?? "HOOKPILOT"}
              </p>
              <h1>{titles[page].title}</h1>
              <p className="page-description">{titles[page].description}</p>
            </div>
            {page === "keys" && (
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setKeyNameError("");
                  setCreateOpen(true);
                }}
              >
                <Plus aria-hidden="true" />
                Create API key
              </button>
            )}
          </div>

          {page === "overview" && (
            <OverviewPage
              context={context}
              currentEnvironment={currentEnvironment}
              onNavigate={setPage}
            />
          )}
          {page === "keys" && (
            <ApiKeysPage
              keys={keys}
              error={keysError}
              loading={keysLoading}
              onCreate={() => setCreateOpen(true)}
              onRevoke={setRevokeKey}
            />
          )}
          {page === "workspaces" && (
            <WorkspacesPage
              context={context}
              currentEnvironment={currentEnvironment}
              onChangeEnvironment={changeEnvironment}
              onContextChange={(updated) => setContext((previous) => ({ ...previous, ...updated }))}
              onNotify={notify}
            />
          )}
          {page === "destinations" && <DestinationsPage feed={destinations} eventTypes={eventTypes ?? []} eventTypesLoading={eventTypesLoading} eventTypesError={eventTypesError} loading={destinationsLoading} error={destinationsError} refresh={refreshDestinations} onLoadMore={async () => { if (!destinations?.next_cursor) return; const next = await requestApiPage<Destination>(`/api/backend/destinations?limit=50&starting_after=${encodeURIComponent(destinations.next_cursor)}`); await refreshDestinations((current) => current ? { ...next, data: [...current.data, ...next.data] } : next); }} notify={notify} />}
          {page === "events" && <EventsPage feed={events} loading={eventsLoading} error={eventsError} refresh={refreshEvents} notify={notify} onLoadMore={async () => { if (!events?.next_cursor) return; const next = await requestApiPage<EventItem>(`/api/backend/events?limit=50&starting_after=${encodeURIComponent(events.next_cursor)}`); await refreshEvents((current) => current ? { ...next, data: [...current.data, ...next.data] } : next); }} />}
          {page === "deliveries" && <DeliveriesPage feed={deliveries} loading={deliveriesLoading} error={deliveriesError} refresh={refreshDeliveries} onLoadMore={async () => { if (!deliveries?.next_cursor) return; const next = await requestApiPage<DeliveryItem>(`/api/backend/deliveries?limit=50&starting_after=${deliveries.next_cursor}`); await refreshDeliveries((current) => current ? { ...next, data: [...current.data, ...next.data] } : next); }} notify={notify} />}
        </div>
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          <span className="toast-mark">
            {toast.kind === "success" ? (
              <Check aria-hidden="true" />
            ) : (
              <X aria-hidden="true" />
            )}
          </span>
          {toast.text}
          <button
            type="button"
            className="icon-button toast-dismiss"
            aria-label="Dismiss message"
            onClick={() => setToast(null)}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}

      {createOpen && (
        <dialog
          open
          className="modal-backdrop"
          aria-labelledby="create-key-title"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !keyActionPending)
              setCreateOpen(false);
          }}
        >
          <section className="modal-card" role="dialog" aria-modal="true">
            <button
              className="icon-button modal-close"
              type="button"
              aria-label="Close dialog"
              onClick={() => setCreateOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
            <div className="modal-icon">
              <KeyRound aria-hidden="true" />
            </div>
            <p className="eyebrow">NEW CREDENTIAL</p>
            <h2 id="create-key-title">Create an API key</h2>
            <p className="modal-description">
              This key will be scoped to your currently selected{" "}
              <strong>{currentEnvironment?.name ?? "environment"}</strong>{" "}
              environment.
            </p>
            <form className="modal-form" onSubmit={createApiKey} noValidate>
              <label className="field-label" htmlFor="api-key-name">
                Key name
                <input
                  autoFocus
                  id="api-key-name"
                  value={keyName}
                  maxLength={100}
                  onChange={(event) => {
                    setKeyName(event.target.value);
                    setKeyNameError("");
                  }}
                  placeholder="e.g. Checkout service"
                  aria-invalid={!!keyNameError}
                />
              </label>
              {keyNameError && (
                <p className="field-error" role="alert">
                  {keyNameError}
                </p>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={keyActionPending}
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={keyActionPending}
                >
                  {keyActionPending ? "Creating…" : "Create key"}
                  <ArrowRight aria-hidden="true" />
                </button>
              </div>
            </form>
          </section>
        </dialog>
      )}

      {createdKey && (
        <dialog
          open
          className="modal-backdrop"
          aria-labelledby="created-key-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") setCreatedKey(null);
          }}
        >
          <section
            className="modal-card secret-modal"
            role="dialog"
            aria-modal="true"
          >
            <button
              className="icon-button modal-close"
              type="button"
              aria-label="Close dialog"
              onClick={() => setCreatedKey(null)}
            >
              <X aria-hidden="true" />
            </button>
            <div className="modal-icon success-icon">
              <ShieldCheck aria-hidden="true" />
            </div>
            <p className="eyebrow">KEY CREATED</p>
            <h2 id="created-key-title">Copy your secret now</h2>
            <p className="modal-description">
              This is the only time your full secret will be shown. Store it
              securely; HookPilot cannot retrieve it later.
            </p>
            <div className="secret-box">
              <code>{createdKey.secret}</code>
              <button
                type="button"
                className="button button-secondary copy-button"
                onClick={copySecret}
              >
                {copied ? (
                  <Check aria-hidden="true" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="secret-warning">
              <LockKeyhole aria-hidden="true" />
              Never share this value or commit it to source control.
            </p>
            <button
              type="button"
              className="button button-primary full-width"
              onClick={() => setCreatedKey(null)}
            >
              I&apos;ve saved my key
            </button>
          </section>
        </dialog>
      )}

      {revokeKey && (
        <dialog
          open
          className="modal-backdrop"
          aria-labelledby="revoke-key-title"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !keyActionPending) setRevokeKey(null);
          }}
        >
          <section className="modal-card" role="dialog" aria-modal="true">
            <button
              className="icon-button modal-close"
              type="button"
              aria-label="Close dialog"
              disabled={keyActionPending}
              onClick={() => setRevokeKey(null)}
            >
              <X aria-hidden="true" />
            </button>
            <div className="modal-icon danger-icon">
              <LockKeyhole aria-hidden="true" />
            </div>
            <p className="eyebrow">REVOKE ACCESS</p>
            <h2 id="revoke-key-title">Revoke this key?</h2>
            <p className="modal-description">
              <strong>{revokeKey.name}</strong> will stop working immediately.
              Any integration using it will need a replacement key.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={keyActionPending}
                onClick={() => setRevokeKey(null)}
              >
                Keep key
              </button>
              <button
                type="button"
                className="button button-danger"
                disabled={keyActionPending}
                onClick={revokeApiKey}
              >
                {keyActionPending ? "Revoking…" : "Revoke key"}
              </button>
            </div>
          </section>
        </dialog>
      )}
    </div>
  );
}

function OverviewPage({
  context,
  currentEnvironment,
  onNavigate,
}: {
  context: DashboardContext;
  currentEnvironment: Environment | null;
  onNavigate: (page: PageName) => void;
}) {
  const memberCount =
    context.memberships?.length ?? (context.workspace ? 1 : 0);
  return (
    <div className="overview-content">
      <section className="welcome-banner">
        <div className="welcome-copy">
          <div className="welcome-kicker">
            <Sparkles aria-hidden="true" />
            YOUR CONTROL ROOM
          </div>
          <h2>
            Good to have you back,{" "}
            {context.user.displayName?.split(" ")[0] || "there"}.
          </h2>
          <p>
            Your workspace is set up and your{" "}
            {currentEnvironment?.name ?? "selected"} environment is active.
            Choose a next step to get your integrations ready.
          </p>
          <div className="welcome-meta">
            <span className="online-dot" />
            {currentEnvironment?.name ?? "No environment"} environment active
            <span className="meta-divider">·</span>
            {context.role ?? "Member"} access
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-ring ring-one" />
          <div className="art-ring ring-two" />
          <div className="art-core">
            <Webhook />
          </div>
          <span className="art-node node-a" />
          <span className="art-node node-b" />
          <span className="art-node node-c" />
        </div>
      </section>

      <div className="section-heading">
        <div>
          <h2>Get started</h2>
          <p>The core controls available in this API version.</p>
        </div>
      </div>
      <div className="action-grid">
        <button
          type="button"
          className="action-card"
          onClick={() => onNavigate("keys")}
        >
          <span className="action-icon teal-icon">
            <KeyRound aria-hidden="true" />
          </span>
          <span className="action-card-copy">
            <strong>Create an API key</strong>
            <span>Connect your application to HookPilot.</span>
            <em>
              Manage keys <ArrowUpRight aria-hidden="true" />
            </em>
          </span>
          <ArrowRight className="action-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="action-card"
          onClick={() => onNavigate("workspaces")}
        >
          <span className="action-icon blue-icon">
            <Settings2 aria-hidden="true" />
          </span>
          <span className="action-card-copy">
            <strong>Review workspace</strong>
            <span>
              {memberCount}{" "}
              {memberCount === 1
                ? "workspace membership"
                : "workspace memberships"}{" "}
              on this account.
            </span>
            <em>
              Workspace settings <ArrowUpRight aria-hidden="true" />
            </em>
          </span>
          <ArrowRight className="action-arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="action-card"
          onClick={() => onNavigate("destinations")}
        >
          <span className="action-icon neutral-icon">
            <Webhook aria-hidden="true" />
          </span>
          <span className="action-card-copy">
            <strong>Configure a destination</strong>
            <span>
              Connect an endpoint to receive your webhook events.
            </span>
            <em>
              Manage destinations <ArrowUpRight aria-hidden="true" />
            </em>
          </span>
          <ArrowRight className="action-arrow" aria-hidden="true" />
        </button>
      </div>

      <div className="overview-lower">
        <section className="surface-card environment-card">
          <div className="card-heading">
            <span className="small-icon">
              <Globe2 aria-hidden="true" />
            </span>
            <div>
              <h3>Active environment</h3>
              <p>Resources are scoped to this environment.</p>
            </div>
            <span className="live-badge">
              <span className="online-dot" />
              ACTIVE
            </span>
          </div>
          <div className="environment-summary">
            <span className="environment-symbol">
              <Activity aria-hidden="true" />
            </span>
            <div>
              <strong>{currentEnvironment?.name ?? "Not selected"}</strong>
              <span>
                {currentEnvironment?.name === "production"
                  ? "Live traffic environment"
                  : "Development environment"}
              </span>
            </div>
          </div>
          <p className="support-note">
            Use the environment selector in the top bar to switch between your
            available environments.
          </p>
        </section>
        <section className="surface-card workspace-card">
          <div className="card-heading">
            <span className="small-icon">
              <Users aria-hidden="true" />
            </span>
            <div>
              <h3>Workspace</h3>
              <p>Your current organization context.</p>
            </div>
          </div>
          <div className="workspace-summary">
            <span className="workspace-glyph large">
              {(context.workspace?.name ?? "W").slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{context.workspace?.name ?? "No workspace"}</strong>
              <span>
                {context.role ?? "Member"} role · {memberCount} membership
                {memberCount === 1 ? "" : "s"}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="text-action"
            onClick={() => onNavigate("workspaces")}
          >
            View workspace details <ArrowRight aria-hidden="true" />
          </button>
        </section>
      </div>

      <section className="api-status-banner">
        <span className="status-info-icon">
          <BadgeCheck aria-hidden="true" />
        </span>
        <div>
          <strong>API capabilities at a glance</strong>
          <p>
            Authentication, API keys, workspace and environment management,
            destination management is connected. Event and delivery views are coming online.
          </p>
        </div>
        <button
          type="button"
          className="text-action"
          onClick={() => onNavigate("destinations")}
        >
          View destinations <ArrowRight aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}

function ApiKeysPage({
  keys,
  error,
  loading,
  onCreate,
  onRevoke,
}: {
  keys?: ApiKey[];
  error?: Error;
  loading: boolean;
  onCreate: () => void;
  onRevoke: (key: ApiKey) => void;
}) {
  return (
    <div className="data-page-content">
      <div className="section-heading keys-section-heading">
        <div>
          <h2>Your keys</h2>
          <p>
            Keys are scoped to the active environment. Full secrets are only
            shown once.
          </p>
        </div>
        <span className="count-pill">
          {keys?.length ?? 0} {keys?.length === 1 ? "key" : "keys"}
        </span>
      </div>
      <section className="surface-card table-card">
        <div className="table-overflow">
          <table>
            <thead>
              <tr>
                <th scope="col">KEY NAME</th>
                <th scope="col">PREFIX</th>
                <th scope="col">ENVIRONMENT</th>
                <th scope="col">CREATED</th>
                <th scope="col">LAST USED</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6}>
                    <div className="table-loading">
                      <span className="loading-shimmer" />
                      <span className="loading-shimmer short" />
                      <span className="loading-shimmer" />
                    </div>
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={6}>
                    <div className="table-error">
                      <LockKeyhole aria-hidden="true" />
                      <strong>Could not load API keys</strong>
                      <span>{error.message}</span>
                    </div>
                  </td>
                </tr>
              )}
              {!loading &&
                !error &&
                keys?.map((key) => (
                  <tr key={key.id}>
                    <td>
                      <span className="key-name">
                        <span className="key-row-icon">
                          <KeyRound aria-hidden="true" />
                        </span>
                        <strong>{key.name}</strong>
                      </span>
                    </td>
                    <td>
                      <code className="key-prefix">{key.prefix}…</code>
                    </td>
                    <td>
                      <span className="environment-chip">
                        <span className="online-dot" />
                        Current
                      </span>
                    </td>
                    <td>{formatDate(key.createdAt)}</td>
                    <td>{formatDate(key.lastUsedAt)}</td>
                    <td>
                      <button
                        className="row-action"
                        type="button"
                        onClick={() => onRevoke(key)}
                        aria-label={`Revoke ${key.name}`}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              {!loading && !error && (!keys || keys.length === 0) && (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">
                      <div className="empty-icon">
                        <KeyRound aria-hidden="true" />
                      </div>
                      <h3>No API keys yet</h3>
                      <p>
                        Create a key to authenticate your application with
                        HookPilot. Your secret will only be visible once.
                      </p>
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={onCreate}
                      >
                        <Plus aria-hidden="true" />
                        Create your first key
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>
            <LockKeyhole aria-hidden="true" />
            Secrets are never included in this list.
          </span>
          <span>Scoped to the selected environment</span>
        </div>
      </section>
      <section className="key-guidance">
        <div className="guidance-icon">
          <ShieldCheck aria-hidden="true" />
        </div>
        <div>
          <strong>Keep your keys secure</strong>
          <p>
            Use a separate key for each integration. Revoke credentials
            immediately if they may have been exposed.
          </p>
        </div>
        <span className="guidance-aside">Secrets are stored as hashes</span>
      </section>
    </div>
  );
}

function WorkspacesPage({
  context,
  currentEnvironment,
  onChangeEnvironment,
  onContextChange,
  onNotify,
}: {
  context: DashboardContext;
  currentEnvironment: Environment | null;
  onChangeEnvironment: (id: string) => void;
  onContextChange: (context: Partial<DashboardContext>) => void;
  onNotify: (kind: ToastMessage["kind"], text: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const memberships = context.memberships?.length
    ? context.memberships
    : context.workspace
      ? [{ workspace: context.workspace, role: context.role }]
      : [];
  return (
    <div className="settings-content">
      <div className="settings-actions">
        <button type="button" className="button button-secondary" disabled={pending} onClick={async () => {
          const name = window.prompt("Name for the new workspace:")?.trim(); if (!name) return;
          setPending(true);
          try {
            const created = await requestApi<{ id: string; name: string; slug: string; role: string }>("/api/backend/workspaces", { method: "POST", body: JSON.stringify({ name }) });
            const selected = await requestApi<{ workspace: NonNullable<DashboardContext["workspace"]>; role?: string; environments: Environment[]; activeEnvironment?: Environment | null }>("/api/backend/workspaces/active", { method: "PUT", body: JSON.stringify({ workspaceId: created.id }) });
            onContextChange({ ...selected, memberships: [...memberships, { workspace: created, role: created.role }] }); onNotify("success", `Created ${created.name}.`);
          } catch (cause) { onNotify("error", cause instanceof Error ? cause.message : "Could not create workspace."); }
          finally { setPending(false); }
        }}>{pending ? "Updating…" : "Create workspace"}<Plus aria-hidden="true" /></button>
        {context.workspace && ["owner", "admin"].includes(context.role ?? "") && <button type="button" className="button button-secondary" disabled={pending} onClick={async () => {
          const selectedWorkspace = context.workspace; if (!selectedWorkspace) return;
          const name = window.prompt("Rename workspace:", selectedWorkspace.name)?.trim(); if (!name || name === selectedWorkspace.name) return;
          setPending(true);
          try { const updated = await requestApi<{ id: string; name: string; slug: string }>(`/api/backend/workspaces/${selectedWorkspace.id}`, { method: "PATCH", body: JSON.stringify({ name }) }); onContextChange({ workspace: updated, memberships: memberships.map((item) => item.workspace.id === updated.id ? { ...item, workspace: updated } : item) }); onNotify("success", "Workspace renamed."); }
          catch (cause) { onNotify("error", cause instanceof Error ? cause.message : "Could not rename workspace."); }
          finally { setPending(false); }
        }}>Rename workspace<Settings2 aria-hidden="true" /></button>}
      </div>
      <section className="surface-card settings-card">
        <div className="settings-card-heading">
          <span className="settings-icon">
            <Users aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">CURRENT WORKSPACE</p>
            <h2>{context.workspace?.name ?? "No workspace selected"}</h2>
            <p>Workspace membership and available environments.</p>
          </div>
          <span className="role-badge">{context.role ?? "Member"}</span>
        </div>
        <div className="settings-row">
          <div>
            <strong>Workspace ID</strong>
            <span>
              Use this identifier when coordinating with your workspace owner.
            </span>
          </div>
          <code>{context.workspace?.id ?? "—"}</code>
        </div>
        <div className="settings-row">
          <div>
            <strong>Your role</strong>
            <span>Role permissions are enforced by the backend.</span>
          </div>
          <span className="role-badge">{context.role ?? "Member"}</span>
        </div>
      </section>
      <section className="surface-card settings-card">
        <div className="settings-card-heading">
          <span className="settings-icon env-settings-icon">
            <Globe2 aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">ENVIRONMENT</p>
            <h2>Available environments</h2>
            <p>
              Switching applies to API key management and future resource
              operations.
            </p>
          </div>
        </div>
        <div className="environment-list">
          {context.environments.map((environment) => (
            <div className="environment-list-row" key={environment.id}>
              <span className="env-list-mark">
                <Activity aria-hidden="true" />
              </span>
              <span className="env-list-name">
                <strong>{environment.name}</strong>
                <small>{environment.id}</small>
              </span>
              {currentEnvironment?.id === environment.id ? (
                <span className="selected-label">
                  <Check aria-hidden="true" />
                  Active
                </span>
              ) : (
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => onChangeEnvironment(environment.id)}
                >
                  Set active
                </button>
              )}
            </div>
          ))}
          {context.environments.length === 0 && (
            <p className="empty-line">
              No environments were returned for this account.
            </p>
          )}
        </div>
      </section>
      <section className="surface-card settings-card">
        <div className="settings-card-heading">
          <span className="settings-icon">
            <Users aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">MEMBERSHIP</p>
            <h2>Workspace memberships</h2>
            <p>Memberships provided by your signed-in account.</p>
          </div>
        </div>
        <div className="membership-list">
          {memberships.map((membership) => (
            <div className="membership-row" key={membership.workspace.id}>
              <span className="workspace-glyph small">
                {membership.workspace.name.slice(0, 1).toUpperCase()}
              </span>
              <span>
                <strong>{membership.workspace.name}</strong>
                <small>{membership.workspace.slug}</small>
              </span>
              <span className="role-badge">{membership.role ?? "Member"}</span>
              <span className="current-membership">
                {membership.workspace.id === context.workspace?.id
                  ? "Current"
                  : "Available"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function DestinationsPage({ feed, eventTypes, eventTypesLoading, eventTypesError, loading, error, refresh, onLoadMore, notify }: { feed?: DestinationFeed; eventTypes: string[]; eventTypesLoading: boolean; eventTypesError?: Error; loading: boolean; error?: Error; refresh: () => Promise<DestinationFeed | undefined>; onLoadMore: () => Promise<void>; notify: (kind: ToastMessage["kind"], text: string) => void }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [selectedEventTypes, setSelectedEventTypes] = useState<string[]>([]);
  const [subscriptionDestination, setSubscriptionDestination] = useState<Destination | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingAction, setPendingAction] = useState("");
  const [morePending, setMorePending] = useState(false);
  const [createdSecret, setCreatedSecret] = useState("");
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true);
    try { const result = await requestApi<Destination & { signingSecret: string }>("/api/backend/destinations", { method: "POST", body: JSON.stringify({ name, url, description: description || undefined, event_types: selectedEventTypes }) }); setCreatedSecret(result.signingSecret); setName(""); setUrl(""); setDescription(""); setSelectedEventTypes([]); await refresh(); notify("success", "Destination created."); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not create destination."); }
    finally { setPending(false); }
  }
  async function edit(item: Destination) {
    const nextName = window.prompt("Destination name:", item.name); if (nextName === null) return;
    const nextUrl = window.prompt("Destination URL:", item.url); if (nextUrl === null) return;
    const nextDescription = window.prompt("Description:", item.description ?? ""); if (nextDescription === null) return;
    setPendingAction(item.id); try { await requestApi(`/api/backend/destinations/${item.id}`, { method: "PATCH", body: JSON.stringify({ name: nextName, url: nextUrl, description: nextDescription || null }) }); await refresh(); notify("success", "Destination updated."); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not update destination."); }
    finally { setPendingAction(""); }
  }
  async function remove(item: Destination) {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    setPendingAction(item.id); try { await requestApi(`/api/backend/destinations/${item.id}`, { method: "DELETE" }); await refresh(); notify("success", "Destination deleted."); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not delete destination."); }
    finally { setPendingAction(""); }
  }
  async function toggleStatus(item: Destination) {
    setPendingAction(item.id); try { await requestApi(`/api/backend/destinations/${item.id}`, { method: "PATCH", body: JSON.stringify({ status: item.status === "active" ? "disabled" : "active" }) }); await refresh(); notify("success", `Destination ${item.status === "active" ? "disabled" : "enabled"}.`); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not update destination status."); }
    finally { setPendingAction(""); }
  }
  async function sendTest(item: Destination) {
    setPendingAction(item.id); try { const result = await requestApi<{ delivery_id: string }>(`/api/backend/destinations/${item.id}/test`, { method: "POST", body: "{}" }); notify("success", `Test delivery queued (${result.delivery_id}).`); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not queue test delivery."); }
    finally { setPendingAction(""); }
  }
  async function editSubscriptions(item: Destination) {
    setPendingAction(item.id);
    try {
      const current = await requestApi<{ event_types: string[] }>(`/api/backend/destinations/${item.id}/subscriptions`);
      setSelectedEventTypes(current.event_types);
      setSubscriptionDestination(item);
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not update subscriptions."); }
    finally { setPendingAction(""); }
  }
  async function saveSubscriptions() {
    if (!subscriptionDestination) return;
    setPendingAction(subscriptionDestination.id);
    try {
      await requestApi(`/api/backend/destinations/${subscriptionDestination.id}/subscriptions`, { method: "PUT", body: JSON.stringify({ event_types: selectedEventTypes }) });
      setSubscriptionDestination(null);
      notify("success", "Destination subscriptions updated.");
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not update subscriptions."); }
    finally { setPendingAction(""); }
  }
  async function loadMore() { setMorePending(true); try { await onLoadMore(); } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not load more destinations."); } finally { setMorePending(false); } }
  function toggleEventType(eventType: string) {
    setSelectedEventTypes((current) => current.includes(eventType) ? current.filter((item) => item !== eventType) : [...current, eventType]);
  }
  return <div className="data-page-content">
    <form className="surface-card destination-form" onSubmit={create}>
      <h2>Add a destination</h2>
      <label className="field-label">Name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Inventory service" /></label>
      <label className="field-label">HTTPS URL<input required type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/webhooks" /></label>
      <label className="field-label">Description<input maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Optional" /></label>
      <fieldset className="event-type-options"><legend>Listen for events</legend>{eventTypesLoading ? <small>Loading event types…</small> : eventTypesError ? <small role="alert">Could not load event types: {eventTypesError.message}</small> : eventTypes.length ? eventTypes.map((eventType) => <label key={eventType}><input type="checkbox" checked={selectedEventTypes.includes(eventType)} onChange={() => toggleEventType(eventType)} />{eventType}</label>) : <small>No event types exist yet. Publish an event first, then add a subscription.</small>}</fieldset>
      <button className="button button-primary" disabled={pending}>{pending ? "Creating…" : "Create destination"}<Plus aria-hidden="true" /></button>
    </form>
    {createdSecret && <div className="secret-box"><code>{createdSecret}</code><button className="button button-secondary" type="button" onClick={() => navigator.clipboard.writeText(createdSecret).then(() => notify("success", "Signing secret copied."))}>Copy signing secret</button><button className="row-action" type="button" onClick={() => setCreatedSecret("")}>Dismiss</button><p>Save this signing secret now. It will not be shown again.</p></div>}
    {subscriptionDestination && <section className="surface-card settings-card"><div className="settings-card-heading"><h2>Events for {subscriptionDestination.name}</h2><button type="button" className="row-action" onClick={() => setSubscriptionDestination(null)}>Close</button></div><fieldset className="event-type-options">{eventTypesLoading ? <small>Loading event types…</small> : eventTypesError ? <small role="alert">Could not load event types: {eventTypesError.message}</small> : eventTypes.length ? eventTypes.map((eventType) => <label key={eventType}><input type="checkbox" checked={selectedEventTypes.includes(eventType)} onChange={() => toggleEventType(eventType)} />{eventType}</label>) : <small>No event types are available.</small>}</fieldset><button type="button" className="button button-primary" disabled={!!pendingAction || !!eventTypesError} onClick={() => void saveSubscriptions()}>{pendingAction ? "Saving…" : "Save subscriptions"}</button></section>}
    <section className="surface-card table-card"><div className="table-overflow"><table><thead><tr><th>Name</th><th>URL</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>
      {loading && <tr><td colSpan={5}>Loading destinations…</td></tr>}{error && <tr><td colSpan={5} role="alert">{error.message}</td></tr>}
      {!loading && !error && feed?.data.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.description}</small></td><td><code>{item.url}</code></td><td>{item.status}</td><td>{formatDate(item.createdAt)}</td><td><button className="row-action" type="button" disabled={!!pendingAction} onClick={() => edit(item)}>{pendingAction === item.id ? "Working…" : "Edit"}</button> <button className="row-action" type="button" disabled={!!pendingAction} onClick={() => editSubscriptions(item)}>Subscriptions</button> <button className="row-action" type="button" disabled={!!pendingAction} onClick={() => sendTest(item)}>Test</button> <button className="row-action" type="button" disabled={!!pendingAction} onClick={() => toggleStatus(item)}>{item.status === "active" ? "Disable" : "Enable"}</button> <button className="row-action" type="button" disabled={!!pendingAction} onClick={() => remove(item)}>Delete</button></td></tr>)}
      {!loading && !error && !feed?.data.length && <tr><td colSpan={5}>No destinations yet. Add your first endpoint above.</td></tr>}
    </tbody></table></div></section>{feed?.has_more && <button type="button" className="button button-secondary" disabled={morePending} onClick={() => void loadMore()}>{morePending ? "Loading…" : "Load more destinations"}</button>}
  </div>;
}

function EventsPage({ feed, loading, error, refresh, notify, onLoadMore }: { feed?: { data: EventItem[]; has_more: boolean; next_cursor: string | null }; loading: boolean; error?: Error; refresh: () => Promise<unknown>; notify: (kind: ToastMessage["kind"], text: string) => void; onLoadMore: () => Promise<void> }) {
  const [detail, setDetail] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState("");
  const [editing, setEditing] = useState<{ id: string; eventType: string } | null>(null);
  const [editPayload, setEditPayload] = useState("");
  const [editOccurredAt, setEditOccurredAt] = useState("");
  const [editPending, setEditPending] = useState(false);
  const [eventType, setEventType] = useState("");
  const [payload, setPayload] = useState("{\n  \n}");
  const [createPending, setCreatePending] = useState(false);
  const [morePending, setMorePending] = useState(false);
  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let parsedPayload: unknown;
    try { parsedPayload = JSON.parse(payload); }
    catch { notify("error", "Payload must be valid JSON."); return; }
    if (!parsedPayload || typeof parsedPayload !== "object" || Array.isArray(parsedPayload)) { notify("error", "Payload must be a JSON object."); return; }
    setCreatePending(true);
    try {
      const result = await requestApi<{ event_id: string; deliveries_created: number }>("/api/backend/events/dashboard", { method: "POST", body: JSON.stringify({ event_type: eventType, payload: parsedPayload }) });
      setEventType(""); setPayload("{\n  \n}");
      await refresh();
      notify("success", `Event accepted (${result.event_id}); ${result.deliveries_created} deliveries queued.`);
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not publish event."); }
    finally { setCreatePending(false); }
  }
  async function inspect(id: string) { setPendingId(id); try { setDetail(JSON.stringify(await requestApi(`/api/backend/events/${id}`), null, 2)); } catch (cause) { setDetail(JSON.stringify({ error: cause instanceof Error ? cause.message : "Could not load event." }, null, 2)); } finally { setPendingId(""); } }
  async function beginEdit(event: EventItem) {
    setPendingId(event.id);
    try {
      const item = await requestApi<{ payload: Record<string, unknown>; occurredAt?: string | null }>(`/api/backend/events/${event.id}`);
      setEditing({ id: event.id, eventType: event.eventType });
      setEditPayload(JSON.stringify(item.payload, null, 2));
      setEditOccurredAt(item.occurredAt ? new Date(item.occurredAt).toISOString().slice(0, 16) : "");
      setDetail(null);
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not load event for editing."); }
    finally { setPendingId(""); }
  }
  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    let parsedPayload: unknown;
    try { parsedPayload = JSON.parse(editPayload); } catch { notify("error", "Payload must be valid JSON."); return; }
    if (!parsedPayload || typeof parsedPayload !== "object" || Array.isArray(parsedPayload)) { notify("error", "Payload must be a JSON object."); return; }
    setEditPending(true);
    try {
      await requestApi(`/api/backend/events/${editing.id}`, { method: "PATCH", body: JSON.stringify({ payload: parsedPayload, occurred_at: editOccurredAt ? new Date(editOccurredAt).toISOString() : null }) });
      setEditing(null); await refresh(); notify("success", "Event updated.");
    } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not update event."); }
    finally { setEditPending(false); }
  }
  async function removeEvent(event: EventItem) {
    if (!window.confirm(`Delete event ${event.eventType} (${event.id})?`)) return;
    setPendingId(event.id);
    try { await requestApi(`/api/backend/events/${event.id}`, { method: "DELETE" }); await refresh(); notify("success", "Event deleted."); }
    catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not delete event."); }
    finally { setPendingId(""); }
  }
  async function loadMore() { setMorePending(true); try { await onLoadMore(); } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not load more events."); } finally { setMorePending(false); } }
  return <div className="data-page-content"><form className="surface-card event-composer" onSubmit={publish}><h2>Publish an event</h2><label className="field-label">Event type<input required maxLength={200} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" value={eventType} onChange={(event) => setEventType(event.target.value)} placeholder="order.created" /></label><label className="field-label">Payload (JSON)<textarea required rows={5} value={payload} onChange={(event) => setPayload(event.target.value)} spellCheck={false} /></label><button className="button button-primary" disabled={createPending}>{createPending ? "Publishing…" : "Publish event"}<Plus aria-hidden="true" /></button></form><section className="surface-card table-card"><div className="table-overflow"><table><thead><tr><th>Event type</th><th>Event ID</th><th>Occurred</th><th>Accepted</th><th /></tr></thead><tbody>
    {loading && <tr><td colSpan={5}>Loading events…</td></tr>}{error && <tr><td colSpan={5} role="alert">{error.message}</td></tr>}
    {!loading && !error && feed?.data.map((event) => <tr key={event.id}><td><strong>{event.eventType}</strong></td><td><code>{event.id}</code></td><td>{formatDate(event.occurredAt)}</td><td>{formatDate(event.createdAt)}</td><td><button className="row-action" type="button" disabled={pendingId === event.id} onClick={() => inspect(event.id)}>View payload</button> <button className="row-action" type="button" disabled={pendingId === event.id} onClick={() => void beginEdit(event)}>Modify</button> <button className="row-action" type="button" disabled={pendingId === event.id} onClick={() => void removeEvent(event)}>Delete</button></td></tr>)}
    {!loading && !error && !feed?.data.length && <tr><td colSpan={5}>No events have been accepted in this environment.</td></tr>}
  </tbody></table></div></section>{feed?.has_more && <button type="button" className="button button-secondary" disabled={morePending} onClick={() => void loadMore()}>{morePending ? "Loading…" : "Load more events"}</button>}{editing && <form className="surface-card event-composer" onSubmit={saveEdit}><div className="settings-card-heading"><h2>Modify {editing.eventType}</h2><button className="row-action" type="button" onClick={() => setEditing(null)}>Close</button></div><p><code>{editing.id}</code></p><label className="field-label">Payload (JSON)<textarea required rows={8} value={editPayload} onChange={(event) => setEditPayload(event.target.value)} spellCheck={false} /></label><label className="field-label">Occurred at<input type="datetime-local" value={editOccurredAt} onChange={(event) => setEditOccurredAt(event.target.value)} /></label><button className="button button-primary" disabled={editPending}>{editPending ? "Saving…" : "Save changes"}</button></form>}{detail && <section className="surface-card settings-card"><div className="settings-card-heading"><h2>Event details</h2><button className="row-action" type="button" onClick={() => setDetail(null)}>Close</button></div><pre className="data-json-output">{detail}</pre></section>}</div>;
}

function DeliveriesPage({ feed, loading, error, refresh, onLoadMore, notify }: { feed?: { data: DeliveryItem[]; has_more: boolean; next_cursor: string | null }; loading: boolean; error?: Error; refresh: () => Promise<unknown>; onLoadMore: () => Promise<void>; notify: (kind: ToastMessage["kind"], text: string) => void }) {
  const [attempts, setAttempts] = useState<{ id: string; records: unknown[] } | null>(null);
  const [morePending, setMorePending] = useState(false);
  async function replay(item: DeliveryItem) { const reason = window.prompt("Replay reason (optional):", ""); if (reason === null) return; try { await requestApi(`/api/backend/deliveries/${item.id}/replay`, { method: "POST", body: JSON.stringify({ reason }) }); await refresh(); notify("success", "Replay queued as a new delivery."); } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not replay delivery."); } }
  async function showAttempts(item: DeliveryItem) { try { const records = await requestApi<unknown[]>(`/api/backend/deliveries/${item.id}/attempts`); setAttempts({ id: item.id, records }); } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not load attempts."); } }
  async function loadMore() { setMorePending(true); try { await onLoadMore(); } catch (cause) { notify("error", cause instanceof Error ? cause.message : "Could not load more deliveries."); } finally { setMorePending(false); } }
  return <div className="data-page-content"><section className="surface-card table-card"><div className="table-overflow"><table><thead><tr><th>Event type</th><th>Destination</th><th>Status</th><th>Attempts</th><th>Created</th><th>Actions</th></tr></thead><tbody>
    {loading && <tr><td colSpan={6}>Loading deliveries…</td></tr>}{error && <tr><td colSpan={6} role="alert">{error.message}</td></tr>}
    {!loading && !error && feed?.data.map((item) => <tr key={item.id}><td><strong>{item.eventType}</strong><small>{item.eventId}</small></td><td>{item.destinationName}</td><td>{item.status}</td><td>{item.attemptCount}</td><td>{formatDate(item.createdAt)}</td><td><button className="row-action" type="button" onClick={() => showAttempts(item)}>Attempts</button> <button className="row-action" type="button" onClick={() => replay(item)}>Replay</button></td></tr>)}
    {!loading && !error && !feed?.data.length && <tr><td colSpan={6}>No deliveries have been created in this environment.</td></tr>}
  </tbody></table></div></section>{feed?.has_more && <button type="button" className="button button-secondary" disabled={morePending} onClick={() => void loadMore()}>{morePending ? "Loading…" : "Load more deliveries"}</button>}{attempts && <section className="surface-card settings-card"><div className="settings-card-heading"><h2>Delivery attempts</h2><button className="row-action" type="button" onClick={() => setAttempts(null)}>Close</button></div><pre className="data-json-output">{JSON.stringify(attempts.records, null, 2)}</pre></section>}</div>;
}

