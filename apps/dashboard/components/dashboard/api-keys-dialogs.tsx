"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Check, Copy, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { requestApi } from "@/lib/api-client";
import { Modal } from "./modal";
import type { ApiKey, CreatedKey } from "./types";

export function CreateKeyDialog({
  environmentName,
  onClose,
  onCreated,
}: {
  environmentName: string;
  onClose: () => void;
  onCreated: (created: CreatedKey) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a name for this key.");
      return;
    }
    if (trimmed.length > 100) {
      setError("Use 100 characters or fewer.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const created = await requestApi<CreatedKey>("/api/backend/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      onCreated(created);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this key.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      eyebrow="New credential"
      title="Create an API key"
      icon={<KeyRound aria-hidden="true" />}
      description={
        <>
          This key is scoped to the <strong>{environmentName}</strong> environment.
        </>
      }
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <form className="modal-form" onSubmit={submit} noValidate>
        <label className="field-label" htmlFor="api-key-name">
          Key name
          <input
            id="api-key-name"
            data-autofocus
            value={name}
            maxLength={100}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            placeholder="e.g. Checkout service"
            aria-invalid={!!error}
            aria-describedby={error ? "api-key-name-error" : undefined}
          />
        </label>
        {error && (
          <p className="field-error" id="api-key-name-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={pending}>
            {pending ? "Creating…" : "Create key"}
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function CreatedKeyDialog({ createdKey, onClose }: { createdKey: CreatedKey; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(createdKey.secret);
      setCopied(true);
      setCopyError("");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyError("Clipboard access is unavailable. Select and copy the key manually.");
    }
  }

  return (
    <Modal
      eyebrow="Key created"
      title="Copy your secret now"
      icon={<ShieldCheck aria-hidden="true" />}
      width="lg"
      description="This is the only time the full secret will be shown. Store it securely — HookPilot can't retrieve it later."
      onClose={onClose}
    >
      <div className="secret-box">
        <code>{createdKey.secret}</code>
        <button type="button" className="button button-secondary button-sm copy-button" onClick={copySecret}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {copyError && (
        <p className="field-error secret-copy-error" role="alert">
          {copyError}
        </p>
      )}
      <p className="secret-warning">
        <LockKeyhole aria-hidden="true" />
        Never share this value or commit it to source control.
      </p>
      <button type="button" className="button button-primary full-width" onClick={onClose}>
        I&apos;ve saved my key
      </button>
    </Modal>
  );
}

export function RevokeKeyDialog({
  apiKey,
  pending,
  onClose,
  onConfirm,
}: {
  apiKey: ApiKey;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      eyebrow="Revoke access"
      title="Revoke this key?"
      icon={<LockKeyhole aria-hidden="true" />}
      tone="danger"
      description={
        <>
          <strong>{apiKey.name}</strong> will stop working immediately. Any integration using it will need a
          replacement key.
        </>
      }
      onClose={() => {
        if (!pending) onClose();
      }}
    >
      <div className="modal-actions">
        <button type="button" className="button button-secondary" disabled={pending} onClick={onClose}>
          Keep key
        </button>
        <button type="button" className="button button-danger" disabled={pending} onClick={onConfirm}>
          {pending ? "Revoking…" : "Revoke key"}
        </button>
      </div>
    </Modal>
  );
}
