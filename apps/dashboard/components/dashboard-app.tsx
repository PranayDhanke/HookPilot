"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Check, X } from "lucide-react";
import { AuthScreen } from "@/components/auth-screen";
import { ApiKeysPage } from "@/components/dashboard/api-keys-page";
import { CreateKeyDialog, CreatedKeyDialog, RevokeKeyDialog } from "@/components/dashboard/api-keys-dialogs";
import { DeliveriesPage } from "@/components/dashboard/deliveries-page";
import { DestinationsPage } from "@/components/dashboard/destinations-page";
import { EventsPage } from "@/components/dashboard/events-page";
import { OverviewPage } from "@/components/dashboard/overview-page";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Topbar } from "@/components/dashboard/topbar";
import { WorkspacesPage } from "@/components/dashboard/workspaces-page";
import {
  pageMeta,
  type ApiKey,
  type CreatedKey,
  type DeliveryItem,
  type Destination,
  type DestinationFeed,
  type EventItem,
  type PageName,
  type ToastMessage,
} from "@/components/dashboard/types";
import { requestApi, requestApiPage, type ApiPage } from "@/lib/api-client";
import type { DashboardContext, Environment } from "@/lib/session";

export function DashboardApp({ initialSession }: { initialSession: DashboardContext | null }) {
  const router = useRouter();
  if (!initialSession) return <AuthScreen onAuthenticated={() => router.refresh()} />;
  return <AuthenticatedDashboard initialSession={initialSession} />;
}

function AuthenticatedDashboard({ initialSession }: { initialSession: DashboardContext }) {
  const router = useRouter();
  const [page, setPage] = useState<PageName>("overview");
  const [context, setContext] = useState(initialSession);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [environmentPending, setEnvironmentPending] = useState(false);
  const [workspacePending, setWorkspacePending] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createdKey, setCreatedKey] = useState<CreatedKey | null>(null);
  const [revokeKey, setRevokeKey] = useState<ApiKey | null>(null);
  const [keyActionPending, setKeyActionPending] = useState(false);

  const currentEnvironment: Environment | null =
    context.activeEnvironment ??
    context.environments.find((item) => item.name === "development") ??
    context.environments[0] ??
    null;

  const keysActive = page === "keys" || page === "overview";
  const destinationsActive = page === "destinations" || page === "overview";
  const eventsActive = page === "events" || page === "overview";
  const deliveriesActive = page === "deliveries" || page === "overview";

  const {
    data: keys,
    error: keysError,
    isLoading: keysLoading,
    mutate: refreshKeys,
  } = useSWR<ApiKey[]>(keysActive ? "/api/backend/api-keys" : null, requestApi);
  const {
    data: destinations,
    error: destinationsError,
    isLoading: destinationsLoading,
    mutate: refreshDestinations,
  } = useSWR<DestinationFeed>(
    destinationsActive ? "/api/backend/destinations?limit=50" : null,
    requestApiPage<Destination>,
  );
  const {
    data: eventTypes,
    error: eventTypesError,
    isLoading: eventTypesLoading,
  } = useSWR<string[]>(page === "destinations" ? "/api/backend/event-types" : null, requestApi);
  const {
    data: events,
    error: eventsError,
    isLoading: eventsLoading,
    mutate: refreshEvents,
  } = useSWR<ApiPage<EventItem>>(eventsActive ? "/api/backend/events?limit=50" : null, requestApiPage<EventItem>);
  const {
    data: deliveries,
    error: deliveriesError,
    isLoading: deliveriesLoading,
    mutate: refreshDeliveries,
  } = useSWR<ApiPage<DeliveryItem>>(
    deliveriesActive ? "/api/backend/deliveries?limit=50" : null,
    requestApiPage<DeliveryItem>,
  );

  function notify(kind: ToastMessage["kind"], text: string) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ kind, text });
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }

  function navigate(next: PageName) {
    setPage(next);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
  }

  async function refreshActiveData() {
    const refreshes: Promise<unknown>[] = [];
    if (keysActive) refreshes.push(refreshKeys());
    if (destinationsActive) refreshes.push(refreshDestinations());
    if (eventsActive) refreshes.push(refreshEvents());
    if (deliveriesActive) refreshes.push(refreshDeliveries());
    await Promise.allSettled(refreshes);
  }

  async function changeWorkspace(workspaceId: string) {
    if (!workspaceId || workspaceId === context.workspace?.id || workspacePending) return;
    setWorkspacePending(true);
    try {
      const result = await requestApi<{
        workspace: NonNullable<DashboardContext["workspace"]>;
        role?: string;
        environments: Environment[];
        activeEnvironment?: Environment | null;
      }>("/api/backend/workspaces/active", {
        method: "PUT",
        body: JSON.stringify({ workspaceId }),
      });
      setContext((previous) => ({ ...previous, ...result }));
      await refreshActiveData();
      notify("success", `Switched to ${result.workspace.name}.`);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not switch workspace.");
    } finally {
      setWorkspacePending(false);
    }
  }

  async function changeEnvironment(environmentId: string) {
    if (!environmentId || environmentId === currentEnvironment?.id || environmentPending) return;
    setEnvironmentPending(true);
    try {
      const result = await requestApi<{ activeEnvironment: Environment }>("/api/backend/environment/change", {
        method: "PUT",
        body: JSON.stringify({ environmentId }),
      });
      setContext((previous) => ({ ...previous, activeEnvironment: result.activeEnvironment }));
      await refreshActiveData();
      notify("success", `Environment changed to ${result.activeEnvironment.name}.`);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not change environment.");
    } finally {
      setEnvironmentPending(false);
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
      const revokedName = revokeKey.name;
      await refreshKeys().catch(() => undefined);
      setRevokeKey(null);
      notify("success", `${revokedName} has been revoked.`);
    } catch (error) {
      notify("error", error instanceof Error ? error.message : "Could not revoke this key.");
    } finally {
      setKeyActionPending(false);
    }
  }

  async function signOut() {
    try {
      await fetch("/api/session", { method: "DELETE", credentials: "same-origin" });
      router.refresh();
    } catch {
      notify("error", "Could not end this session. Please try again.");
    }
  }

  async function loadMoreDestinations() {
    if (!destinations?.next_cursor) return;
    const next = await requestApiPage<Destination>(
      `/api/backend/destinations?limit=50&starting_after=${encodeURIComponent(destinations.next_cursor)}`,
    );
    await refreshDestinations(
      (current) => (current ? { ...next, data: [...current.data, ...next.data] } : next),
      { revalidate: false },
    );
  }

  async function loadMoreEvents() {
    if (!events?.next_cursor) return;
    const next = await requestApiPage<EventItem>(
      `/api/backend/events?limit=50&starting_after=${encodeURIComponent(events.next_cursor)}`,
    );
    await refreshEvents(
      (current) => (current ? { ...next, data: [...current.data, ...next.data] } : next),
      { revalidate: false },
    );
  }

  async function loadMoreDeliveries() {
    if (!deliveries?.next_cursor) return;
    const next = await requestApiPage<DeliveryItem>(
      `/api/backend/deliveries?limit=50&starting_after=${encodeURIComponent(deliveries.next_cursor)}`,
    );
    await refreshDeliveries(
      (current) => (current ? { ...next, data: [...current.data, ...next.data] } : next),
      { revalidate: false },
    );
  }

  const userName = context.user.displayName?.trim() || context.user.email.split("@")[0] || "Developer";
  const initials = userName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="dashboard-layout">
      <Sidebar
        context={context}
        page={page}
        open={mobileNavOpen}
        userName={userName}
        initials={initials}
        workspacePending={workspacePending}
        onNavigate={navigate}
        onChangeWorkspace={changeWorkspace}
        onClose={() => setMobileNavOpen(false)}
        onSignOut={() => void signOut()}
      />

      {mobileNavOpen && (
        <button
          type="button"
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <main className="main-area">
        <Topbar
          page={page}
          workspaceName={context.workspace?.name ?? null}
          environments={context.environments}
          currentEnvironment={currentEnvironment}
          environmentPending={environmentPending}
          userEmail={context.user.email}
          initials={initials}
          onChangeEnvironment={(environmentId) => void changeEnvironment(environmentId)}
          onOpenNav={() => setMobileNavOpen(true)}
        />

        <div className="page-content">
          <div className="page-heading-row">
            <div>
              <p className="eyebrow">{context.workspace?.name ?? "HookPilot"}</p>
              <h1>{pageMeta[page].title}</h1>
              <p className="page-description">{pageMeta[page].description}</p>
            </div>
          </div>

          {page === "overview" && (
            <OverviewPage
              context={context}
              currentEnvironment={currentEnvironment}
              onNavigate={navigate}
              onCreateKey={() => setCreateOpen(true)}
              data={{
                keys,
                keysLoading,
                keysError,
                destinations,
                destinationsLoading,
                destinationsError,
                events,
                eventsLoading,
                eventsError,
                deliveries,
                deliveriesLoading,
                deliveriesError,
              }}
            />
          )}

          {page === "keys" && (
            <ApiKeysPage
              keys={keys}
              loading={keysLoading}
              error={keysError}
              environmentName={currentEnvironment?.name ?? "Current"}
              onRetry={() => void refreshKeys()}
              onCreate={() => setCreateOpen(true)}
              onRevoke={setRevokeKey}
            />
          )}

          {page === "workspaces" && (
            <WorkspacesPage
              context={context}
              currentEnvironment={currentEnvironment}
              environmentPending={environmentPending}
              onChangeEnvironment={(environmentId) => void changeEnvironment(environmentId)}
              onContextChange={(patch) => setContext((previous) => ({ ...previous, ...patch }))}
              onNotify={notify}
            />
          )}

          {page === "destinations" && (
            <DestinationsPage
              feed={destinations}
              eventTypes={eventTypes ?? []}
              eventTypesLoading={eventTypesLoading}
              eventTypesError={eventTypesError}
              loading={destinationsLoading}
              error={destinationsError}
              refresh={refreshDestinations}
              onLoadMore={loadMoreDestinations}
              notify={notify}
            />
          )}

          {page === "events" && (
            <EventsPage
              feed={events}
              loading={eventsLoading}
              error={eventsError}
              refresh={refreshEvents}
              onLoadMore={loadMoreEvents}
              notify={notify}
            />
          )}

          {page === "deliveries" && (
            <DeliveriesPage
              feed={deliveries}
              loading={deliveriesLoading}
              error={deliveriesError}
              refresh={refreshDeliveries}
              onLoadMore={loadMoreDeliveries}
              notify={notify}
            />
          )}
        </div>
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status" aria-live="polite">
          <span className="toast-mark">
            {toast.kind === "success" ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
          </span>
          <span className="toast-text">{toast.text}</span>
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
        <CreateKeyDialog
          environmentName={currentEnvironment?.name ?? "selected"}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCreateOpen(false);
            setCreatedKey(created);
            void refreshKeys().catch(() => undefined);
          }}
        />
      )}

      {createdKey && <CreatedKeyDialog createdKey={createdKey} onClose={() => setCreatedKey(null)} />}

      {revokeKey && (
        <RevokeKeyDialog
          apiKey={revokeKey}
          pending={keyActionPending}
          onClose={() => {
            if (!keyActionPending) setRevokeKey(null);
          }}
          onConfirm={() => void revokeApiKey()}
        />
      )}
    </div>
  );
}
