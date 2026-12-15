import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import type { IThreadResourceLink } from "@uikit/shell-api/contracts";
import { shell } from "../../shell";
import { canLinkResourceUiStub } from "./context-capabilities";
import { PlusIcon } from "../icons";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const kindGlyph: Record<string, string> = {
  jam_board: "▦",
  connector: "◉",
  computer: "▣",
  file: "▤",
  site: "◎",
  design: "◇",
  mailbox: "✉",
  vault: "⚿",
  secret: "⚿",
  skill: "✦",
};

function ContextHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className="shell-context-head">
      <div>
        <h2>Thread context</h2>
        <span>Resources linked to this conversation</span>
      </div>
      <button
        type="button"
        className="shell-icon-button shell-context-close"
        aria-label="Close context"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}

function ResourceItem({ link }: { link: IThreadResourceLink }) {
  return (
    <article className="shell-resource-item">
      <span className="shell-resource-glyph" aria-hidden="true">
        {kindGlyph[link.kind] ?? "◈"}
      </span>
      <div className="shell-resource-copy">
        <strong>{link.name}</strong>
        <span>{link.kind.replace("_", " ")}</span>
        <div className="shell-resource-access">
          {link.access.inspect ? <span>Inspect</span> : null}
          {link.access.use ? <span>Use</span> : null}
          {link.access.write ? <span>Write</span> : null}
        </div>
      </div>
    </article>
  );
}

function LinkedResources({
  links,
  canLink,
}: {
  links: readonly IThreadResourceLink[];
  canLink: boolean;
}) {
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Linked resources</h3>
        <span>{links.length}</span>
      </div>
      {links.length === 0 ? (
        <div className="shell-context-empty">
          <p>No resources linked yet.</p>
          <span>
            Connectors, computers, files, and boards attached here become shared
            context for this thread.
          </span>
        </div>
      ) : (
        <div className="shell-resource-list">
          {links.map(link => (
            <ResourceItem key={link.resourceId} link={link} />
          ))}
        </div>
      )}
      {canLink ? (
        <button
          type="button"
          className="shell-link-resource-button"
          disabled
          title="Resource linking arrives with the Library milestone"
        >
          {PlusIcon}
          Link resource
        </button>
      ) : null}
    </section>
  );
}

function PresenceSection({ state }: { state: ShellState }) {
  const snapshot = state.snapshot;
  if (!snapshot) return null;
  return (
    <section className="shell-context-section">
      <div className="shell-context-section-head">
        <h3>Participants</h3>
        <span>{snapshot.presence.length}</span>
      </div>
      <div className="shell-presence-list">
        {snapshot.presence.map(person => (
          <div className="shell-presence-row" key={person.userId}>
            <span
              className="shell-presence-dot"
              style={{ background: person.color ?? "#6d5efc" }}
            />
            <span>{person.name}</span>
            <span className="shell-pill">Online</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ContextPanel({
  state,
  api,
}: {
  state: ShellState;
  api: ShellApi;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  if (!snapshot || !me) return null;
  const canLink = canLinkResourceUiStub(me.isPrincipal, snapshot.thread);
  return (
    <div className="shell-context-inner">
      <ContextHeader onClose={() => api.toggleContext()} />
      <div className="shell-context-scroll">
        <LinkedResources links={snapshot.resourceLinks} canLink={canLink} />
        <PresenceSection state={state} />
        {snapshot.thread.readOnly ? (
          <div className="shell-context-note">
            This read-only thread can be linked as reference context from other
            threads later.
          </div>
        ) : null}
      </div>
    </div>
  );
}
