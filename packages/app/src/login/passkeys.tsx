import * as React from "react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { postJson } from "./api";
import type { PasskeyInfo, Providers } from "./types";

export function OAuthButtons({
  providers,
  next,
}: {
  providers: Providers;
  next: string | null;
}) {
  if (!providers.google) return null;
  const start = next
    ? `/api/auth/oauth/google/start?next=${encodeURIComponent(next)}`
    : "/api/auth/oauth/google/start";
  return (
    <>
      <div className="login-oauth">
        <a href={start}>Continue with Google</a>
      </div>
      <div className="login-divider">
        <span>or</span>
      </div>
    </>
  );
}

export function PasskeyButton({ onSignedIn }: { onSignedIn: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const signIn = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await postJson<{
        options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
        challengeId: string;
      }>("/api/auth/passkey/login/options", {});
      const response = await startAuthentication({ optionsJSON: data.options });
      await postJson("/api/auth/passkey/login/verify", {
        challengeId: data.challengeId,
        response,
      });
      onSignedIn();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Passkey failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-passkey">
      <button type="button" onClick={signIn} disabled={busy}>
        {busy ? "Waiting for passkey…" : "Sign in with passkey"}
      </button>
      {error ? <p className="login-error">{error}</p> : null}
    </div>
  );
}

export function AddPasskey({ onAdded }: { onAdded: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");

  const add = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await postJson<{
        options: Parameters<typeof startRegistration>[0]["optionsJSON"];
        challengeId: string;
      }>("/api/auth/passkey/register/options", {});
      const response = await startRegistration({ optionsJSON: data.options });
      await postJson("/api/auth/passkey/register/verify", {
        challengeId: data.challengeId,
        response,
      });
      setMessage("Passkey added.");
      onAdded();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Passkey failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-passkey">
      <button type="button" onClick={add} disabled={busy}>
        {busy ? "Creating passkey…" : "Add a passkey"}
      </button>
      <p className="login-hint">
        Skip Google next time by saving a passkey for this account.
      </p>
      {message ? <p className="login-success">{message}</p> : null}
      {error ? <p className="login-error">{error}</p> : null}
    </div>
  );
}

function PasskeyRow({
  passkey,
  onRemove,
}: {
  passkey: PasskeyInfo;
  onRemove: () => void;
}) {
  return (
    <div className="login-passkey-row">
      <span>
        Added {new Date(passkey.createdAt).toLocaleDateString()}
        {passkey.lastUsedAt
          ? ` · used ${new Date(passkey.lastUsedAt).toLocaleDateString()}`
          : ""}
      </span>
      <button type="button" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

export function PasskeyManager({ onChanged }: { onChanged: () => void }) {
  const [passkeys, setPasskeys] = React.useState<PasskeyInfo[]>([]);
  const [error, setError] = React.useState("");

  const load = async () => {
    const response = await fetch("/api/auth/passkeys");
    if (!response.ok) return;
    const data = (await response.json()) as { passkeys?: PasskeyInfo[] };
    setPasskeys(data.passkeys ?? []);
  };

  React.useEffect(() => {
    let active = true;
    void fetch("/api/auth/passkeys")
      .then(response => (response.ok ? response.json() : { passkeys: [] }))
      .then((data: { passkeys?: PasskeyInfo[] }) => {
        if (active) setPasskeys(data.passkeys ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const remove = async (id: string) => {
    const response = await fetch(`/api/auth/passkeys/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError("Could not remove passkey");
      return;
    }
    onChanged();
    await load();
  };

  return (
    <div className="login-passkey-list">
      <p className="login-hint">Passkeys on this account</p>
      {passkeys.map(passkey => (
        <PasskeyRow
          key={passkey.id}
          passkey={passkey}
          onRemove={() => void remove(passkey.id)}
        />
      ))}
      {error ? <p className="login-error">{error}</p> : null}
    </div>
  );
}
