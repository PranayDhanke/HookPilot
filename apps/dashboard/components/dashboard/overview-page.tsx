"use client";

import { Activity, ArrowRight, ChevronRight, Globe2, KeyRound, Send, Users, Webhook } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { DashboardContext, Environment } from "@/lib/session";
import type { OverviewData, PageName } from "./types";

type OverviewPageProps = {
  context: DashboardContext;
  currentEnvironment: Environment | null;
  data: OverviewData;
  onNavigate: (page: PageName) => void;
  onCreateKey: () => void;
};

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function OverviewPage({ context, currentEnvironment, data, onNavigate, onCreateKey }: OverviewPageProps) {
  const memberCount = context.memberships?.length ?? (context.workspace ? 1 : 0);
  const firstName = context.user.displayName?.trim().split(/\s+/)[0] || "there";
  const environmentName = currentEnvironment?.name ?? "No environment";

  const feedCount = (feed?: { data: unknown[]; has_more: boolean }) =>
    feed ? `${feed.data.length}${feed.has_more ? "+" : ""}` : undefined;
  const showCount = (loading: boolean, error: Error | undefined, value?: string) =>
    loading ? "…" : error || value === undefined ? "—" : value;

  const steps: { id: PageName; label: string; hint: string; icon: LucideIcon; value: string }[] = [
    {
      id: "keys",
      label: "API keys",
      hint: "Authenticate requests",
      icon: KeyRound,
      value: showCount(data.keysLoading, data.keysError, data.keys ? String(data.keys.length) : undefined),
    },
    {
      id: "events",
      label: "Events",
      hint: "Accepted in this environment",
      icon: Activity,
      value: showCount(data.eventsLoading, data.eventsError, feedCount(data.events)),
    },
    {
      id: "deliveries",
      label: "Deliveries",
      hint: "Queued for destinations",
      icon: Send,
      value: showCount(data.deliveriesLoading, data.deliveriesError, feedCount(data.deliveries)),
    },
    {
      id: "destinations",
      label: "Destinations",
      hint: "Endpoints receiving events",
      icon: Webhook,
      value: showCount(data.destinationsLoading, data.destinationsError, feedCount(data.destinations)),
    },
  ];

  return (
    <div className="page-stack">
      <section className="greeting-card">
        <div className="greeting-copy">
          <p className="greeting-status">
            <span className="status-dot" />
            <span>{capitalize(environmentName)} environment active</span>
            <span className="meta-dot" aria-hidden="true">
              ·
            </span>
            <span>{capitalize(context.role ?? "member")} access</span>
          </p>
          <h2>Good to have you back, {firstName}.</h2>
          <p>
            Your workspace is ready. Create an API key, publish an event, or add a destination to watch your
            pipeline move.
          </p>
        </div>
        <div className="greeting-actions">
          <button type="button" className="button button-primary" onClick={onCreateKey}>
            <KeyRound aria-hidden="true" />
            Create API key
          </button>
          <button type="button" className="button button-secondary" onClick={() => onNavigate("events")}>
            <Send aria-hidden="true" />
            Publish an event
          </button>
        </div>
      </section>

      <section className="pipeline-section" aria-labelledby="pipeline-title">
        <div className="section-heading">
          <div>
            <h2 id="pipeline-title">Your pipeline at a glance</h2>
            <p>Live counts for the {environmentName} environment. Select a stage to open it.</p>
          </div>
        </div>
        <ol className="pipeline">
          {steps.map(({ id, label, hint, icon: Icon, value }, index) => (
            <li key={id} className="pipeline-item">
              <button
                type="button"
                className="pipeline-step"
                onClick={() => onNavigate(id)}
                aria-label={`${label}: ${value}. Open ${label}.`}
              >
                <span className="pipeline-icon">
                  <Icon aria-hidden="true" />
                </span>
                <span className="pipeline-label">{label}</span>
                <span className="pipeline-value">{value}</span>
                <span className="pipeline-hint">{hint}</span>
              </button>
              {index < steps.length - 1 && <ChevronRight className="pipeline-arrow" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </section>

      <div className="info-grid">
        <section className="card info-card">
          <div className="info-card-head">
            <span className="info-icon">
              <Globe2 aria-hidden="true" />
            </span>
            <div>
              <h3>Active environment</h3>
              <p>API keys and events are scoped here.</p>
            </div>
            <span className="status-pill status-pill-success">
              <span className="status-dot" />
              Active
            </span>
          </div>
          <div className="info-card-body">
            <strong className="info-name">{environmentName}</strong>
            <p className="info-meta">
              {currentEnvironment?.name === "production"
                ? "Live traffic environment."
                : "Safe space for testing integrations."}
            </p>
          </div>
          <button type="button" className="text-link" onClick={() => onNavigate("workspaces")}>
            Manage environments <ArrowRight aria-hidden="true" />
          </button>
        </section>

        <section className="card info-card">
          <div className="info-card-head">
            <span className="info-icon">
              <Users aria-hidden="true" />
            </span>
            <div>
              <h3>Workspace</h3>
              <p>The organization context you&apos;re working in.</p>
            </div>
          </div>
          <div className="info-card-body info-card-workspace">
            <span className="workspace-glyph large" aria-hidden="true">
              {(context.workspace?.name ?? "W").slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong className="info-name">{context.workspace?.name ?? "No workspace"}</strong>
              <p className="info-meta">
                {capitalize(context.role ?? "member")} role · {memberCount} workspace
                {memberCount === 1 ? "" : "s"} on this account
              </p>
            </div>
          </div>
          <button type="button" className="text-link" onClick={() => onNavigate("workspaces")}>
            Workspace settings <ArrowRight aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  );
}
