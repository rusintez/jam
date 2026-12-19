import * as React from "react";
import { Button } from "@/components/ui/button";
import type { IAuthProviders } from "@uikit/shell-api/contracts";
import { LogInIcon, SparklesIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";

const AUTH_ERRORS: Record<string, string> = {
  oauth_unconfigured: "Google sign-in is not configured.",
  oauth_failed: "Google sign-in failed. Please try again.",
  oauth_state: "Your sign-in session expired. Please try again.",
  oauth_profile: "Your Google account email could not be verified.",
};

const queryError = () => {
  if (typeof globalThis.location === "undefined") return "";
  const code = new URLSearchParams(globalThis.location.search).get(
    "auth_error",
  );
  return code ? (AUTH_ERRORS[code] ?? "Sign-in failed. Please try again.") : "";
};

const googleStartUrl = () => {
  const next = `${globalThis.location.pathname}${globalThis.location.search}`;
  const clean = next.startsWith("/invite/") ? next : "/";
  return `/api/auth/google/start?next=${encodeURIComponent(clean)}`;
};

function AuthHeader() {
  return (
    <header className="shell-auth-head">
      <span className="shell-auth-mark" aria-hidden="true">
        <SparklesIcon size={20} />
      </span>
      <h1>Shell</h1>
      <p>Your team's shared AI workspace.</p>
    </header>
  );
}

function DevSignInButton({ transport }: { transport: IShellTransport }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const devSignIn = async () => {
    if (!transport.devSignIn || busy) return;
    setBusy(true);
    setError("");
    try {
      await transport.devSignIn();
      globalThis.location.reload();
    } catch (nextError) {
      setBusy(false);
      setError(
        nextError instanceof Error ? nextError.message : "Dev sign-in failed",
      );
    }
  };
  return (
    <>
      <Button
        className="shell-auth-button"
        disabled={busy}
        onClick={() => void devSignIn()}
      >
        {busy ? "Signing in…" : "Continue as local dev"}
      </Button>
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

function AuthActions({
  transport,
  providers,
}: {
  transport: IShellTransport;
  providers: IAuthProviders | null;
}) {
  if (!providers) {
    return (
      <div className="shell-auth-loading">
        <span className="shell-spinner" aria-hidden="true" />
        <span>Checking sign-in options…</span>
      </div>
    );
  }
  return (
    <div className="shell-auth-actions">
      {providers.google ? (
        <Button
          variant="default"
          className="shell-auth-button"
          onClick={() => globalThis.location.assign(googleStartUrl())}
        >
          <LogInIcon size={16} aria-hidden="true" />
          Continue with Google
        </Button>
      ) : null}
      {providers.dev ? <DevSignInButton transport={transport} /> : null}
      {!providers.google && !providers.dev ? (
        <p className="shell-form-error" role="alert">
          No sign-in providers are configured.
        </p>
      ) : null}
    </div>
  );
}

export function AuthScreen({ transport }: { transport: IShellTransport }) {
  const [providers, setProviders] = React.useState<IAuthProviders | null>(null);
  const [error, setError] = React.useState(queryError);
  React.useEffect(() => {
    let alive = true;
    document.title = "Sign in — Breezy 2.0-beta";
    void transport
      .getAuthProviders()
      .then(next => {
        if (alive) setProviders(next);
      })
      .catch(nextError => {
        if (!alive) return;
        setError(
          nextError instanceof Error
            ? nextError.message
            : "Could not load sign-in options",
        );
      });
    return () => {
      alive = false;
    };
  }, [transport]);
  return (
    <main className="shell-auth">
      <section className="shell-auth-panel">
        <AuthHeader />
        <AuthActions transport={transport} providers={providers} />
        {error ? (
          <p className="shell-form-error shell-auth-error" role="alert">
            {error}
          </p>
        ) : null}
        <p className="shell-auth-note">
          New here? Signing in with Google creates your workspace automatically.
        </p>
      </section>
    </main>
  );
}
