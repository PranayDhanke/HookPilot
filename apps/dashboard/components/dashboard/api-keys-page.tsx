"use client";

import { KeyRound, LockKeyhole, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { formatDate } from "@/lib/api-client";
import type { ApiKey } from "./types";

type ApiKeysPageProps = {
  keys?: ApiKey[];
  loading: boolean;
  error?: Error;
  environmentName: string;
  onRetry: () => void;
  onCreate: () => void;
  onRevoke: (key: ApiKey) => void;
};

export function ApiKeysPage({ keys, loading, error, environmentName, onRetry, onCreate, onRevoke }: ApiKeysPageProps) {
  const count = keys?.length ?? 0;
  return (
    <div className="page-stack">
      <div className="section-heading">
        <div>
          <h2>Active keys</h2>
          <p>Keys are scoped to the active environment. Full secrets are shown once at creation.</p>
        </div>
        <div className="section-actions">
          <span className="count-pill">
            {count} {count === 1 ? "key" : "keys"}
          </span>
          <button type="button" className="button button-primary button-sm" onClick={onCreate}>
            <Plus aria-hidden="true" />
            Create API key
          </button>
        </div>
      </div>

      <section className="card table-card">
        <div className="table-scroll">
          <table aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Prefix</th>
                <th scope="col">Environment</th>
                <th scope="col">Created</th>
                <th scope="col">Last used</th>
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
                      <span className="skeleton skeleton-short" />
                    </td>
                    <td>
                      <span className="skeleton skeleton-short" />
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
                  <td colSpan={6}>
                    <div className="table-state" role="alert">
                      <span className="empty-icon">
                        <LockKeyhole aria-hidden="true" />
                      </span>
                      <strong>Could not load API keys</strong>
                      <p>{error.message}</p>
                      <button type="button" className="button button-secondary button-sm" onClick={onRetry}>
                        <RefreshCw aria-hidden="true" />
                        Try again
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {!loading &&
                !error &&
                keys?.map((key) => (
                  <tr key={key.id}>
                    <td>
                      <span className="row-title">
                        <span className="row-icon">
                          <KeyRound aria-hidden="true" />
                        </span>
                        <strong>{key.name}</strong>
                      </span>
                    </td>
                    <td>
                      <code className="mono-chip">{key.prefix}…</code>
                    </td>
                    <td>
                      <span className="env-chip">
                        <span className="status-dot" />
                        {environmentName}
                      </span>
                    </td>
                    <td>{formatDate(key.createdAt)}</td>
                    <td>{formatDate(key.lastUsedAt)}</td>
                    <td className="cell-actions">
                      <button
                        type="button"
                        className="button button-danger-outline button-xs"
                        onClick={() => onRevoke(key)}
                        aria-label={`Revoke ${key.name}`}
                      >
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}

              {!loading && !error && count === 0 && (
                <tr>
                  <td colSpan={6}>
                    <div className="table-state">
                      <span className="empty-icon">
                        <KeyRound aria-hidden="true" />
                      </span>
                      <strong>No API keys yet</strong>
                      <p>
                        Create a key to authenticate your application with HookPilot. The secret is only visible
                        once.
                      </p>
                      <button type="button" className="button button-primary button-sm" onClick={onCreate}>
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

      <section className="notice-card">
        <span className="notice-icon">
          <ShieldCheck aria-hidden="true" />
        </span>
        <div>
          <strong>Keep your keys secure</strong>
          <p>
            Use a separate key for each integration, and revoke a credential as soon as it may have been
            exposed. Secrets are stored as hashes and can&apos;t be recovered later.
          </p>
        </div>
      </section>
    </div>
  );
}
