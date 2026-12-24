"use client";

import { ChevronDown, Globe2, Menu } from "lucide-react";
import type { Environment } from "@/lib/session";
import { pageMeta, type PageName } from "./types";

type TopbarProps = {
  page: PageName;
  workspaceName: string | null;
  environments: Environment[];
  currentEnvironment: Environment | null;
  environmentPending: boolean;
  userEmail: string;
  initials: string;
  onChangeEnvironment: (environmentId: string) => void;
  onOpenNav: () => void;
};

export function Topbar({
  page,
  workspaceName,
  environments,
  currentEnvironment,
  environmentPending,
  userEmail,
  initials,
  onChangeEnvironment,
  onOpenNav,
}: TopbarProps) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button mobile-menu-button"
        aria-label="Open navigation"
        onClick={onOpenNav}
      >
        <Menu aria-hidden="true" />
      </button>

      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <span>{workspaceName ?? "Workspace"}</span>
        <span className="breadcrumb-slash" aria-hidden="true">
          /
        </span>
        <strong aria-current="page">{pageMeta[page].title}</strong>
      </nav>

      <div className="topbar-right">
        <label className="environment-select">
          <span className="environment-caption">
            <Globe2 aria-hidden="true" />
            Environment
          </span>
          <span className="environment-control">
            <select
              value={currentEnvironment?.id ?? ""}
              disabled={environmentPending || environments.length === 0}
              aria-label="Active environment"
              aria-busy={environmentPending}
              onChange={(event) => onChangeEnvironment(event.target.value)}
            >
              {environments.length === 0 && <option value="">None</option>}
              {environments.map((environment) => (
                <option key={environment.id} value={environment.id}>
                  {environment.name}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </span>
        </label>

        <span className="topbar-divider" aria-hidden="true" />
        <span className="avatar top-avatar" title={userEmail} aria-label={`Signed in as ${userEmail}`}>
          {initials}
        </span>
      </div>
    </header>
  );
}
