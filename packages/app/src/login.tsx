import "./login.css";
import * as React from "react";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";

type SessionUser = { id: string; email: string };
type Session = { user: SessionUser | null; hasPasskey: boolean };
type Providers = { google: boolean };

const noProviders: Providers = { google: false };

const readNext = () => {
  const value = new URLSearchParams(window.location.search).get("next");
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value === "/docs" ? "/" : value;
};

async function readProviders(): Promise<Providers> {
  const response = await fetch("/api/auth/oauth/providers");
  if (!response.ok) return noProviders;
  return (await response.json()) as Providers;
}

async function readSession(): Promise<Session> {
  const response = await fetch("/api/auth/session");
  if (!response.ok) return { user: null, hasPasskey: false };
  return (await response.json()) as Session;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

function OAuthButtons({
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

function PasskeyButton({ onSignedIn }: { onSignedIn: () => void }) {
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

function AddPasskey({ onAdded }: { onAdded: () => void }) {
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

type PasskeyInfo = {
  id: string;
  createdAt: number;
  lastUsedAt: number | null;
};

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

function PasskeyManager({ onChanged }: { onChanged: () => void }) {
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

function AccountPanel({
  session,
  next,
  onRefresh,
  onSignedOut,
}: {
  session: Session;
  next: string | null;
  onRefresh: () => void;
  onSignedOut: () => void;
}) {
  const logout = async () => {
    await postJson("/api/auth/logout", {});
    onSignedOut();
  };

  return (
    <div className="login-account">
      <p className="login-signed-in">
        Signed in as <strong>{session.user?.email}</strong>
      </p>
      {session.hasPasskey ? (
        <PasskeyManager onChanged={onRefresh} />
      ) : (
        <AddPasskey onAdded={onRefresh} />
      )}
      <div className="login-actions">
        <a className="login-continue" href={next ?? "/"}>
          {next?.startsWith("/board") ? "Back to board" : "Continue to home"}
        </a>
        <button type="button" onClick={() => void logout()}>
          Sign out
        </button>
      </div>
    </div>
  );
}

function SignedOutPanel({
  providers,
  next,
  onSignedIn,
}: {
  providers: Providers;
  next: string | null;
  onSignedIn: () => void;
}) {
  return (
    <>
      <OAuthButtons providers={providers} next={next} />
      <PasskeyButton onSignedIn={onSignedIn} />
    </>
  );
}

function LoginHeader({
  signedIn,
  providers,
}: {
  signedIn: boolean;
  providers: Providers;
}) {
  const subtitle = signedIn
    ? "Your boards are available across devices."
    : providers.google
      ? "Continue with Google, or use a passkey."
      : "Use a passkey if this device has one.";
  return (
    <>
      <h1>{signedIn ? "Your account" : "Sign in"}</h1>
      <p className="login-subtitle">{subtitle}</p>
    </>
  );
}

function useProviders() {
  const [providers, setProviders] = React.useState<Providers>(noProviders);
  React.useEffect(() => {
    void readProviders()
      .then(setProviders)
      .catch(() => setProviders(noProviders));
  }, []);
  return providers;
}

function LoginBrand() {
  return (
    <a className="login-brand" href="/">
      <span className="login-mark" aria-hidden="true" />
      <span>Board</span>
    </a>
  );
}

function LoginBody({
  session,
  providers,
  next,
  onRefresh,
  onSignedIn,
  onSignedOut,
}: {
  session: Session | null;
  providers: Providers;
  next: string | null;
  onRefresh: () => void;
  onSignedIn: () => void;
  onSignedOut: () => void;
}) {
  if (session === null) {
    return <p className="login-hint">Checking session…</p>;
  }
  if (session.user) {
    return (
      <AccountPanel
        session={session}
        next={next}
        onRefresh={onRefresh}
        onSignedOut={onSignedOut}
      />
    );
  }
  return (
    <SignedOutPanel providers={providers} next={next} onSignedIn={onSignedIn} />
  );
}

export function LoginPage() {
  const [session, setSession] = React.useState<Session | null>(null);
  const providers = useProviders();
  const next = readNext();
  const signedIn = Boolean(session?.user);

  const refresh = React.useCallback(async () => {
    try {
      setSession(await readSession());
    } catch {
      setSession({ user: null, hasPasskey: false });
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    void readSession()
      .then(result => {
        if (active) setSession(result);
      })
      .catch(() => {
        if (active) setSession({ user: null, hasPasskey: false });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="login-page">
      <div className="login-card">
        <LoginBrand />
        <LoginHeader signedIn={signedIn} providers={providers} />
        <LoginBody
          session={session}
          providers={providers}
          next={next}
          onRefresh={() => void refresh()}
          onSignedIn={() => {
            window.location.assign(next ?? "/");
          }}
          onSignedOut={() => setSession({ user: null, hasPasskey: false })}
        />
      </div>
    </main>
  );
}
