import "./login.css";
import * as React from "react";
import { noProviders, readProviders, readSession, readNext } from "./login/api";
import { AccountPanel, LoginHeader, SignedOutPanel } from "./login/account";
import type { Providers, Session } from "./login/types";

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
