import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type {
  IAuthProviders,
  IInviteAcceptResult,
  IInvitePreview,
  IUser,
} from "@uikit/shell-api/contracts";
import { LogInIcon, MailIcon } from "lucide-react";
import { authStatusOf } from "../transport/http";
import type { IShellTransport } from "../transport/types";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles/shell.css";
import { ThemeProvider } from "./theme";

type IInviteState = {
  preview: IInvitePreview | null;
  user: IUser | null;
  signedIn: boolean | null;
  providers: IAuthProviders | null;
  error: string;
  loading: boolean;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong";

const useInviteState = (transport: IShellTransport, token: string) => {
  const [state, setState] = React.useState<IInviteState>({
    preview: null,
    user: null,
    signedIn: null,
    providers: null,
    error: "",
    loading: true,
  });
  React.useEffect(() => {
    let alive = true;
    document.title = "Accept invite — Shell";
    void (async () => {
      let preview: IInvitePreview | null = null;
      let user: IUser | null = null;
      let signedIn: boolean | null = null;
      let error = "";
      let providers: IAuthProviders | null = null;
      try {
        preview = await transport.getInvitePreview(token);
      } catch (nextError) {
        error = errorText(nextError);
      }
      try {
        const me = await transport.getMe();
        user = me.user;
        signedIn = true;
      } catch (nextError) {
        if (authStatusOf(nextError) === 401) signedIn = false;
        else error = errorText(nextError);
      }
      try {
        providers = await transport.getAuthProviders();
      } catch {
        providers = null;
      }
      if (alive) {
        setState({ preview, user, signedIn, providers, error, loading: false });
      }
    })();
    return () => {
      alive = false;
    };
  }, [token, transport]);
  return state;
};

const invitePath = (token: string) => `/invite/${encodeURIComponent(token)}`;

const googleSignIn = (token: string) => {
  const next = encodeURIComponent(invitePath(token));
  globalThis.location.assign(`/api/auth/google/start?next=${next}`);
};

function InviteSignIn({
  transport,
  token,
  providers,
  openLink,
}: {
  transport: IShellTransport;
  token: string;
  providers: IAuthProviders | null;
  openLink: boolean;
}) {
  const [busy, setBusy] = React.useState(false);
  const devSignIn = async () => {
    if (!transport.devSignIn || busy) return;
    setBusy(true);
    try {
      await transport.devSignIn();
      globalThis.location.reload();
    } catch {
      setBusy(false);
    }
  };
  return (
    <div className="shell-auth-actions">
      <p className="shell-auth-note">
        {openLink
          ? "Sign in to join this thread."
          : "Sign in with the Google account this invite was sent to."}
      </p>
      <Button
        data-variant="solid"
        className="shell-auth-button"
        onClick={() => googleSignIn(token)}
      >
        <LogInIcon size={16} aria-hidden="true" />
        Continue with Google
      </Button>
      {providers?.dev ? (
        <Button
          className="shell-auth-button"
          disabled={busy}
          onClick={() => void devSignIn()}
        >
          {busy ? "Signing in…" : "Continue as local dev"}
        </Button>
      ) : null}
    </div>
  );
}

function InviteSummary({ preview }: { preview: IInvitePreview }) {
  return (
    <div className="shell-invite-summary">
      <span className="shell-auth-mark" aria-hidden="true">
        <MailIcon size={20} />
      </span>
      <h1>Join {preview.threadTitle}</h1>
      <p>
        <strong>{preview.inviterName}</strong> invited you to a thread in{" "}
        <strong>{preview.workspaceName}</strong>.
      </p>
    </div>
  );
}

function SignedInAs({ user }: { user: IUser }) {
  return (
    <Field name="invite-signed-in">
      <FieldLabel>Signed in as</FieldLabel>
      <Input value={`${user.name} · ${user.email}`} readOnly />
    </Field>
  );
}

function InviteStatusMessage({ state }: { state: IInviteState }) {
  if (state.loading) {
    return (
      <div className="shell-auth-loading">
        <span className="shell-spinner" aria-hidden="true" />
        <span>Loading invite…</span>
      </div>
    );
  }
  if (!state.preview) {
    return (
      <p className="shell-form-error" role="alert">
        {state.error || "This invite could not be found."}
      </p>
    );
  }
  return null;
}

function EmailMismatch({
  state,
  token,
}: {
  state: IInviteState;
  token: string;
}) {
  if (!state.user || !state.preview?.email) return null;
  return (
    <div className="shell-auth-actions">
      <SignedInAs user={state.user} />
      <p className="shell-form-error" role="alert">
        Signed in as {state.user.email}, but this invite was sent to{" "}
        {state.preview.email}.
      </p>
      <Button className="shell-auth-button" onClick={() => googleSignIn(token)}>
        Sign in with another Google account
      </Button>
    </div>
  );
}

function AcceptInviteButton({
  transport,
  token,
  onAccepted,
}: {
  transport: IShellTransport;
  token: string;
  onAccepted: (result: IInviteAcceptResult) => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const accept = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onAccepted(await transport.acceptInvite(token));
    } catch (nextError) {
      setBusy(false);
      setError(errorText(nextError));
    }
  };
  return (
    <div className="shell-auth-actions">
      {error ? (
        <p className="shell-form-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button
        data-variant="solid"
        className="shell-auth-button"
        disabled={busy}
        onClick={() => void accept()}
      >
        {busy ? "Accepting…" : "Accept invite"}
      </Button>
    </div>
  );
}

function SignedInInviteActions({
  state,
  transport,
  token,
  onAccepted,
}: {
  state: IInviteState;
  transport: IShellTransport;
  token: string;
  onAccepted: (result: IInviteAcceptResult) => void;
}) {
  if (!state.user || !state.preview) return null;
  if (
    state.preview.email &&
    state.user.email.toLowerCase() !== state.preview.email.toLowerCase()
  ) {
    return <EmailMismatch state={state} token={token} />;
  }
  return (
    <div className="shell-auth-actions">
      <SignedInAs user={state.user} />
      <AcceptInviteButton
        transport={transport}
        token={token}
        onAccepted={onAccepted}
      />
    </div>
  );
}

function InviteActions({
  state,
  transport,
  token,
  onAccepted,
}: {
  state: IInviteState;
  transport: IShellTransport;
  token: string;
  onAccepted: (result: IInviteAcceptResult) => void;
}) {
  if (state.loading || !state.preview) {
    return <InviteStatusMessage state={state} />;
  }
  if (state.preview.status === "accepted") {
    return (
      <p className="shell-auth-note">This invite has already been used.</p>
    );
  }
  if (state.preview.status === "expired") {
    return <p className="shell-auth-note">This invite has expired.</p>;
  }
  if (!state.signedIn) {
    return (
      <InviteSignIn
        transport={transport}
        token={token}
        providers={state.providers}
        openLink={state.preview.kind === "link"}
      />
    );
  }
  return (
    <SignedInInviteActions
      state={state}
      transport={transport}
      token={token}
      onAccepted={onAccepted}
    />
  );
}

function AcceptedPanel({ accepted }: { accepted: IInviteAcceptResult }) {
  return (
    <section className="shell-auth-panel">
      <div className="shell-invite-summary">
        <span className="shell-auth-mark" aria-hidden="true">
          <MailIcon size={20} />
        </span>
        <h1>You're in</h1>
        <p>
          You now have access to <strong>{accepted.threadTitle}</strong>.
        </p>
      </div>
      <div className="shell-auth-actions">
        <Button
          data-variant="solid"
          className="shell-auth-button"
          onClick={() =>
            globalThis.location.assign(
              `/?workspace=${encodeURIComponent(accepted.workspaceId)}&thread=${encodeURIComponent(accepted.threadId)}`,
            )
          }
        >
          Open thread
        </Button>
      </div>
    </section>
  );
}

function InvitePanel({
  transport,
  token,
}: {
  transport: IShellTransport;
  token: string;
}) {
  const state = useInviteState(transport, token);
  const [accepted, setAccepted] = React.useState<IInviteAcceptResult | null>(
    null,
  );
  if (accepted) return <AcceptedPanel accepted={accepted} />;
  return (
    <section className="shell-auth-panel">
      {state.preview ? <InviteSummary preview={state.preview} /> : null}
      <InviteActions
        state={state}
        transport={transport}
        token={token}
        onAccepted={setAccepted}
      />
      {state.error && state.preview ? (
        <p className="shell-form-error shell-auth-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </section>
  );
}

export function InviteAccept({
  transport,
  token,
}: {
  transport: IShellTransport;
  token: string;
}) {
  return (
    <ThemeProvider>
      <main className="shell-auth">
        <InvitePanel transport={transport} token={token} />
      </main>
    </ThemeProvider>
  );
}
