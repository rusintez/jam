import * as React from "react";
import { postJson } from "./api";
import {
  AddPasskey,
  OAuthButtons,
  PasskeyButton,
  PasskeyManager,
} from "./passkeys";
import type { Providers, Session } from "./types";

export function AccountPanel({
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

export function SignedOutPanel({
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

export function LoginHeader({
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
