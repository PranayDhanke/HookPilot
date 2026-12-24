"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, CircleHelp, LogOut, Webhook, X } from "lucide-react";
import type { DashboardContext } from "@/lib/session";
import { navItems, type PageName } from "./types";

type SidebarProps = {
  context: DashboardContext;
  page: PageName;
  open: boolean;
  userName: string;
  initials: string;
  workspacePending: boolean;
  onNavigate: (page: PageName) => void;
  onChangeWorkspace: (workspaceId: string) => void;
  onClose: () => void;
  onSignOut: () => void;
};

export function Sidebar({
  context,
  page,
  open,
  userName,
  initials,
  workspacePending,
  onNavigate,
  onChangeWorkspace,
  onClose,
  onSignOut,
}: SidebarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!switcherRef.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const memberships = context.memberships?.length
    ? context.memberships
    : context.workspace
      ? [{ workspace: context.workspace, role: context.role }]
      : [];

  return (
    <aside className={`sidebar${open ? " sidebar-open" : ""}`} aria-label="Dashboard navigation">
      <div className="sidebar-head">
        <button type="button" className="brand-lockup sidebar-brand" onClick={() => onNavigate("overview")}>
          <span className="brand-mark">
            <Webhook aria-hidden="true" />
          </span>
          <span>hookpilot</span>
          <span className="brand-beta">BETA</span>
        </button>
        <button type="button" className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>

      <div className="workspace-switcher-wrap" ref={switcherRef}>
        <button
          type="button"
          className="workspace-switcher"
          aria-expanded={menuOpen}
          aria-haspopup="true"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span className="workspace-glyph" aria-hidden="true">
            {(context.workspace?.name ?? "W").slice(0, 1).toUpperCase()}
          </span>
          <span className="workspace-switcher-copy">
            <strong>{context.workspace?.name ?? "Your workspace"}</strong>
            <small>{context.role ?? "Member"} workspace</small>
          </span>
          <ChevronDown className={menuOpen ? "rotated" : ""} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="workspace-menu" role="group" aria-label="Your workspaces">
            <p className="menu-eyebrow">YOUR WORKSPACES</p>
            {memberships.map((membership) => {
              const active = membership.workspace.id === context.workspace?.id;
              return (
                <button
                  key={membership.workspace.id}
                  type="button"
                  className="workspace-option"
                  disabled={workspacePending || active}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeWorkspace(membership.workspace.id);
                  }}
                >
                  <span className="workspace-glyph small" aria-hidden="true">
                    {membership.workspace.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span>
                    <strong>{membership.workspace.name}</strong>
                    <small>
                      {membership.role ?? "Member"}
                      {active ? " · Current" : workspacePending ? " · Switching…" : ""}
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
      <nav className="main-nav" aria-label="Main">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-item${page === id ? " nav-active" : ""}`}
            aria-current={page === id ? "page" : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" className="nav-item" onClick={() => onNavigate("workspaces")}>
          <CircleHelp aria-hidden="true" />
          <span>Help &amp; settings</span>
        </button>
        <div className="profile-row">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="profile-copy">
            <strong>{userName}</strong>
            <small>{context.user.email}</small>
          </span>
          <button
            type="button"
            className="icon-button signout-button"
            aria-label="Sign out"
            title="Sign out"
            onClick={onSignOut}
          >
            <LogOut aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
