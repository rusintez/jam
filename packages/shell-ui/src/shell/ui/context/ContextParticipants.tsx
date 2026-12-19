import * as React from "react";
import type { StateOf, TypesOf } from "@ui-sdk/core";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ICollaborator } from "@uikit/shell-api/contracts";
import { MoreHorizontalIcon, PlusIcon, UserMinusIcon } from "lucide-react";
import { shell } from "../../shell";
import {
  canInviteToThreadUi,
  capabilitiesForAccount,
} from "../../engine/permissions";
import type { IShellTransport } from "../../transport/types";
import { Avatar } from "../avatar";

type ShellState = StateOf<typeof shell, "root">;
type ShellApi = TypesOf<typeof shell>["api"];

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Could not remove participant";

function ParticipantMenu({
  person,
  busy,
  onRemove,
}: {
  person: ICollaborator;
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="shell-context-row-menu"
            aria-label={`Actions for ${person.name}`}
            title="Participant actions"
          >
            <MoreHorizontalIcon size={14} aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent
        className="shell-profile-menu"
        align="end"
        sideOffset={6}
      >
        <DropdownMenuItem
          variant="destructive"
          disabled={busy}
          onClick={onRemove}
        >
          <UserMinusIcon size={14} />
          {busy ? "Removing…" : "Remove from thread"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ParticipantRow({
  person,
  isSelf,
  online,
  canRemove,
  busy,
  onRemove,
}: {
  person: ICollaborator;
  isSelf: boolean;
  online: boolean;
  canRemove: boolean;
  busy: boolean;
  onRemove: () => void;
}) {
  const status = isSelf ? "You" : online ? "Online" : "Has access";
  return (
    <div className="shell-context-row shell-context-person" data-busy={busy}>
      <Avatar name={person.name} picture={person.picture} small />
      <div className="shell-context-row-copy">
        <strong>{person.name}</strong>
        <span>{status}</span>
      </div>
      {canRemove ? (
        <ParticipantMenu person={person} busy={busy} onRemove={onRemove} />
      ) : null}
    </div>
  );
}

function ParticipantList({
  collaborators,
  meId,
  onlineIds,
  canManage,
  busyId,
  onRemove,
}: {
  collaborators: readonly ICollaborator[];
  meId: string;
  onlineIds: ReadonlySet<string>;
  canManage: boolean;
  busyId: string | null;
  onRemove: (person: ICollaborator) => void;
}) {
  return (
    <div className="shell-context-list">
      {collaborators.map(person => (
        <ParticipantRow
          key={person.userId}
          person={person}
          isSelf={person.userId === meId}
          online={onlineIds.has(person.userId)}
          canRemove={canManage && person.userId !== meId}
          busy={busyId === person.userId}
          onRemove={() => onRemove(person)}
        />
      ))}
    </div>
  );
}

function ParticipantsHead({
  count,
  canManage,
  onAdd,
}: {
  count: number;
  canManage: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="shell-context-section-head">
      <div className="shell-context-section-title">
        <h3>Participants</h3>
        <span>{count}</span>
      </div>
      {canManage ? (
        <Button
          variant="ghost"
          size="icon-sm"
          className="shell-context-section-add"
          aria-label="Add participant"
          title="Add participant"
          onClick={onAdd}
        >
          <PlusIcon size={14} aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

const useParticipantRemoval = (
  transport: IShellTransport,
  threadId: string,
  onRefresh: () => Promise<void>,
) => {
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState("");
  const remove = async (person: ICollaborator) => {
    if (busyId) return;
    if (!transport.removeThreadMember) {
      setError("Removing participants is unavailable");
      return;
    }
    setBusyId(person.userId);
    setError("");
    try {
      await transport.removeThreadMember(threadId, person.userId);
      await onRefresh();
    } catch (nextError) {
      setError(errorText(nextError));
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, error, remove };
};

export function ContextParticipants({
  state,
  api,
  transport,
  onRefresh,
}: {
  state: ShellState;
  api: ShellApi;
  transport: IShellTransport;
  onRefresh: () => Promise<void>;
}) {
  const snapshot = state.snapshot;
  const me = state.me;
  const threadId = snapshot?.thread.id ?? "";
  const removal = useParticipantRemoval(transport, threadId, onRefresh);
  if (!snapshot || !me) return null;
  const thread = snapshot.thread;
  const capabilities = capabilitiesForAccount(me, state.home);
  const canManage = canInviteToThreadUi(thread, capabilities);
  const onlineIds = new Set(snapshot.presence.map(person => person.userId));
  return (
    <section className="shell-context-section shell-context-participants">
      <ParticipantsHead
        count={thread.collaborators.length}
        canManage={canManage}
        onAdd={() => api.openInvite()}
      />
      {removal.error ? (
        <p className="shell-form-error" role="alert">
          {removal.error}
        </p>
      ) : null}
      <ParticipantList
        collaborators={thread.collaborators}
        meId={me.user.id}
        onlineIds={onlineIds}
        canManage={canManage}
        busyId={removal.busyId}
        onRemove={person => void removal.remove(person)}
      />
    </section>
  );
}
