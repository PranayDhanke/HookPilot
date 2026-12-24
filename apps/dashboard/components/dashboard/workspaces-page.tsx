"use client";

import { useState, type FormEvent } from "react";
import { Activity, Check, Copy, Globe2, Pencil, Plus, Users } from "lucide-react";
import { requestApi } from "@/lib/api-client";
import type { DashboardContext, Environment } from "@/lib/session";
import { Modal } from "./modal";
import type { ToastMessage } from "./types";

type WorkspacesPageProps = {
  context: DashboardContext;
  currentEnvironment: Environment | null;
  environmentPending: boolean;
  onChangeEnvironment: (environmentId: string) => void;
  onContextChange: (patch: Partial<DashboardContext>) => void;
  onNotify: (kind: ToastMessage["kind"], text: string) => void;
};

export function WorkspacesPage({
  context,
  currentEnvironment,
  environmentPending,
  onChangeEnvironment,
  onContextChange,
  onNotify,
}: WorkspacesPageProps) {
  const [dialog, setDialog] = useState<"create" | "rename" | null>(null);
  const [nameValue, setNameValue] = useState("");
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [idCopied, setIdCopied] = useState(false);

  const memberships = context.memberships?.length
    ? context.memberships
    : context.workspace
      ? [{ workspace: context.workspace, role: context.role }]
      : [];
  const canManage = !!context.workspace && ["owner", "admin"].includes(context.role ?? "");

  function openDialog(next: "create" | "rename") {
    setNameValue(next === "rename" ? (context.workspace?.name ?? "") : "");
    setFormError("");
    setDialog(next);
  }

  function closeDialog() {
    if (!pending) setDialog(null);
  }

  async function submitWorkspace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = nameValue.trim();
    if (!name) {
      setFormError("Enter a workspace name.");
      return;
    }
    if (name.length > 100) {
      setFormError("Use 100 characters or fewer.");
      return;
    }
    setPending(true);
    setFormError("");
    try {
      if (dialog === "create") {
        const created = await requestApi<{ id: string; name: string; slug: string; role: string }>(
          "/api/backend/workspaces",
          { method: "POST", body: JSON.stringify({ name }) },
        );
        const selected = await requestApi<{
          workspace: NonNullable<DashboardContext["workspace"]>;
          role?: string;
          environments: Environment[];
          activeEnvironment?: Environment | null;
        }>("/api/backend/workspaces/active", {
          method: "PUT",
          body: JSON.stringify({ workspaceId: created.id }),
        });
        onContextChange({
          ...selected,
          memberships: [
            ...memberships.filter((item) => item.workspace.id !== created.id),
            { workspace: { id: created.id, name: created.name, slug: created.slug }, role: created.role },
          ],
        });
        setDialog(null);
        onNotify("success", `Created ${created.name}.`);
      } else if (dialog === "rename" && context.workspace) {
        const updated = await requestApi<{ id: string; name: string; slug: string }>(
          `/api/backend/workspaces/${context.workspace.id}`,
          { method: "PATCH", body: JSON.stringify({ name }) },
        );
        onContextChange({
          workspace: updated,
          memberships: memberships.map((item) =>
            item.workspace.id === updated.id ? { ...item, workspace: updated } : item,
          ),
        });
        setDialog(null);
        onNotify("success", "Workspace renamed.");
      }
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Could not save this workspace. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function copyWorkspaceId() {
    if (!context.workspace) return;
    try {
      await navigator.clipboard.writeText(context.workspace.id);
      setIdCopied(true);
      window.setTimeout(() => setIdCopied(false), 2000);
    } catch {
      onNotify("error", "Clipboard access is unavailable. Select and copy the ID manually.");
    }
  }

  return (
    <div className="page-stack">
      <div className="section-heading">
        <div>
          <h2>Workspace settings</h2>
          <p>Rename the current workspace, switch environments, and review your memberships.</p>
        </div>
        <div className="section-actions">
          {canManage && (
            <button type="button" className="button button-secondary button-sm" onClick={() => openDialog("rename")}>
              <Pencil aria-hidden="true" />
              Rename
            </button>
          )}
          <button type="button" className="button button-primary button-sm" onClick={() => openDialog("create")}>
            <Plus aria-hidden="true" />
            New workspace
          </button>
        </div>
      </div>

      <section className="card section-card">
        <header className="card-head">
          <span className="card-head-icon">
            <Users aria-hidden="true" />
          </span>
          <div className="card-head-copy">
            <p className="eyebrow">Current workspace</p>
            <h2>{context.workspace?.name ?? "No workspace selected"}</h2>
            <p>Workspace details and your membership.</p>
          </div>
          <span className="role-badge">{context.role ?? "Member"}</span>
        </header>
        <div className="detail-rows">
          <div className="detail-row">
            <div>
              <strong>Workspace ID</strong>
              <p>Share this identifier when coordinating with your workspace owner.</p>
            </div>
            <span className="detail-value">
              <code>{context.workspace?.id ?? "—"}</code>
              <button
                type="button"
                className="icon-button"
                aria-label={idCopied ? "Workspace ID copied" : "Copy workspace ID"}
                title="Copy workspace ID"
                disabled={!context.workspace}
                onClick={() => void copyWorkspaceId()}
              >
                {idCopied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              </button>
            </span>
          </div>
          <div className="detail-row">
            <div>
              <strong>Workspace slug</strong>
              <p>Used when referencing this workspace in API calls.</p>
            </div>
            <code className="mono-chip">{context.workspace?.slug ?? "—"}</code>
          </div>
          <div className="detail-row">
            <div>
              <strong>Your role</strong>
              <p>Permissions are enforced by the HookPilot API.</p>
            </div>
            <span className="role-badge">{context.role ?? "Member"}</span>
          </div>
        </div>
      </section>

      <section className="card section-card">
        <header className="card-head">
          <span className="card-head-icon">
            <Globe2 aria-hidden="true" />
          </span>
          <div className="card-head-copy">
            <p className="eyebrow">Environment</p>
            <h2>Available environments</h2>
            <p>Switching applies to API keys and all resource operations.</p>
          </div>
        </header>
        <div className="list-rows">
          {context.environments.map((environment) => {
            const active = currentEnvironment?.id === environment.id;
            return (
              <div className="list-row" key={environment.id}>
                <span className="list-mark">
                  <Activity aria-hidden="true" />
                </span>
                <span className="list-copy">
                  <strong>{environment.name}</strong>
                  <small>{environment.id}</small>
                </span>
                {active ? (
                  <span className="active-label">
                    <Check aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    className="button button-secondary button-xs"
                    disabled={environmentPending}
                    onClick={() => onChangeEnvironment(environment.id)}
                  >
                    {environmentPending ? "Switching…" : "Set active"}
                  </button>
                )}
              </div>
            );
          })}
          {context.environments.length === 0 && (
            <p className="empty-line">No environments were returned for this account.</p>
          )}
        </div>
      </section>

      <section className="card section-card">
        <header className="card-head">
          <span className="card-head-icon">
            <Users aria-hidden="true" />
          </span>
          <div className="card-head-copy">
            <p className="eyebrow">Membership</p>
            <h2>Workspace memberships</h2>
            <p>Workspaces your signed-in account can access.</p>
          </div>
        </header>
        <div className="list-rows">
          {memberships.map((membership) => (
            <div className="list-row" key={membership.workspace.id}>
              <span className="workspace-glyph small" aria-hidden="true">
                {membership.workspace.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="list-copy">
                <strong>{membership.workspace.name}</strong>
                <small>{membership.workspace.slug}</small>
              </span>
              <span className="role-badge">{membership.role ?? "Member"}</span>
              <span className="current-tag">
                {membership.workspace.id === context.workspace?.id ? "Current" : "Available"}
              </span>
            </div>
          ))}
        </div>
      </section>

      {dialog && (
        <Modal
          eyebrow={dialog === "create" ? "New workspace" : "Workspace details"}
          title={dialog === "create" ? "Create a workspace" : "Rename workspace"}
          icon={dialog === "create" ? <Plus aria-hidden="true" /> : <Pencil aria-hidden="true" />}
          description={
            dialog === "create"
              ? "A new workspace gets its own environments, API keys, and destinations. You'll switch to it right after creation."
              : "The new name is shown across the dashboard and to everyone in the workspace."
          }
          onClose={closeDialog}
        >
          <form className="modal-form" onSubmit={submitWorkspace} noValidate>
            <label className="field-label" htmlFor="workspace-name">
              Workspace name
              <input
                id="workspace-name"
                data-autofocus
                value={nameValue}
                maxLength={100}
                onChange={(event) => {
                  setNameValue(event.target.value);
                  setFormError("");
                }}
                placeholder="e.g. Acme Labs"
                aria-invalid={!!formError}
                aria-describedby={formError ? "workspace-name-error" : undefined}
              />
            </label>
            {formError && (
              <p className="field-error" id="workspace-name-error" role="alert">
                {formError}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="button button-secondary" disabled={pending} onClick={closeDialog}>
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={pending}>
                {pending
                  ? dialog === "create"
                    ? "Creating…"
                    : "Saving…"
                  : dialog === "create"
                    ? "Create workspace"
                    : "Save name"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
