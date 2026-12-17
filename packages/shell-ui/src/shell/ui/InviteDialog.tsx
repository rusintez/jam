import * as React from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { ITeamMember } from "@uikit/shell-api/contracts";
import { CheckIcon, CopyIcon, XIcon } from "lucide-react";
import type { IShellTransport } from "../transport/types";
import { Avatar } from "./avatar";
import type { IInviteSubmitResult } from "./use-shell-actions";

const useInviteState = (
  onSubmit: (email: string) => Promise<IInviteSubmitResult>,
) => {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [inviteUrl, setInviteUrl] = React.useState("");
  const submit = () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError("");
    void onSubmit(email.trim()).then(result => {
      setBusy(false);
      if (result.error) setError(result.error);
      else setInviteUrl(result.inviteUrl ?? "");
    });
  };
  return { email, setEmail, error, busy, inviteUrl, submit };
};

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const loadAvailableMembers = (
  transport: IShellTransport,
  workspaceId: string,
  existingKey: string,
) => {
  if (!transport.getWorkspaceTeam) return Promise.resolve([] as ITeamMember[]);
  const existing = new Set(existingKey.split(",").filter(Boolean));
  return transport
    .getWorkspaceTeam(workspaceId)
    .then(next => next.members.filter(member => !existing.has(member.userId)));
};

const useMemberList = (
  open: boolean,
  transport: IShellTransport,
  workspaceId: string,
  existingKey: string,
) => {
  const [members, setMembers] = React.useState<ITeamMember[] | null>(null);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (!open || !workspaceId || !transport.getWorkspaceTeam) return;
    let alive = true;
    void loadAvailableMembers(transport, workspaceId, existingKey)
      .then(next => {
        if (alive) setMembers(next);
      })
      .catch(nextError => {
        if (!alive) return;
        setError(errorMessage(nextError, "Could not load workspace members"));
        setMembers([]);
      });
    return () => {
      alive = false;
    };
  }, [existingKey, open, transport, workspaceId]);
  return { members, setMembers, error, setError };
};

const useMemberAdd = (
  transport: IShellTransport,
  threadId: string,
  onMemberAdded: () => void,
  setMembers: React.Dispatch<React.SetStateAction<ITeamMember[] | null>>,
  setError: React.Dispatch<React.SetStateAction<string>>,
) => {
  const [addingId, setAddingId] = React.useState<string | null>(null);
  const [addedName, setAddedName] = React.useState("");
  const add = (member: ITeamMember) => {
    if (!transport.addThreadMember || addingId) return;
    setAddingId(member.userId);
    setError("");
    void transport
      .addThreadMember(threadId, member.userId)
      .then(() => {
        setMembers(current =>
          current
            ? current.filter(item => item.userId !== member.userId)
            : current,
        );
        setAddedName(member.name || member.email);
        onMemberAdded();
      })
      .catch(nextError => {
        setError(errorMessage(nextError, "Could not add member"));
      })
      .finally(() => setAddingId(null));
  };
  return { addingId, addedName, add };
};

const useAvailableMembers = (
  open: boolean,
  transport: IShellTransport,
  workspaceId: string,
  threadId: string,
  existingMemberIds: readonly string[],
  currentUserId: string,
  onMemberAdded: () => void,
) => {
  const existingKey = [...existingMemberIds, currentUserId].join(",");
  const list = useMemberList(open, transport, workspaceId, existingKey);
  const add = useMemberAdd(
    transport,
    threadId,
    onMemberAdded,
    list.setMembers,
    list.setError,
  );
  return {
    members: list.members,
    error: list.error,
    addingId: add.addingId,
    addedName: add.addedName,
    add: add.add,
  };
};
function InviteHeader() {
  return (
    <header className="shell-dialog-head">
      <div>
        <DialogTitle className="shell-dialog-title">Invite people</DialogTitle>
        <DialogDescription className="shell-dialog-description">
          Add teammates already in this workspace instantly, or invite someone
          new by email. They get access to this thread only.
        </DialogDescription>
      </div>
      <DialogClose aria-label="Close invite">
        <XIcon size={15} />
      </DialogClose>
    </header>
  );
}

function InviteSuccess({ inviteUrl }: { inviteUrl: string }) {
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <>
      <Field name="invite-link">
        <FieldLabel>Invite link</FieldLabel>
        <Input
          value={inviteUrl}
          readOnly
          onFocus={event => event.currentTarget.select()}
        />
      </Field>
      <div className="shell-modal-actions">
        <Button onClick={() => void copy()}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <DialogClose>Done</DialogClose>
      </div>
    </>
  );
}

type IMemberForm = ReturnType<typeof useAvailableMembers>;

function InviteMemberRow({
  member,
  adding,
  disabled,
  threadId,
  onAdd,
}: {
  member: ITeamMember;
  adding: boolean;
  disabled: boolean;
  threadId: string;
  onAdd: () => void;
}) {
  const name = member.name || member.email;
  return (
    <article className="shell-invite-member">
      <Avatar name={name} small />
      <div className="shell-invite-member-copy">
        <strong>{name}</strong>
        <span>{member.email}</span>
      </div>
      <span className="shell-pill">
        {member.role === "principal" ? "Principal" : "Member"}
      </span>
      <Button
        data-variant="solid"
        disabled={disabled}
        onClick={onAdd}
        aria-label={`Add ${name} to thread ${threadId}`}
      >
        {adding ? "Adding…" : "Add"}
      </Button>
    </article>
  );
}

function WorkspaceMemberPicker({
  form,
  threadId,
}: {
  form: IMemberForm;
  threadId: string;
}) {
  return (
    <section className="shell-invite-members">
      <div className="shell-invite-section-head">
        <strong>People in this workspace</strong>
        <span>Instant access</span>
      </div>
      {form.addedName ? (
        <p className="shell-invite-added" role="status">
          {form.addedName} now has access to this thread.
        </p>
      ) : null}
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      {form.members === null ? (
        <p className="shell-invite-empty">Loading workspace teammates…</p>
      ) : form.members.length === 0 ? (
        <p className="shell-invite-empty">
          Everyone in this workspace already has access to this thread.
        </p>
      ) : (
        <div className="shell-invite-member-list">
          {form.members.map(member => (
            <InviteMemberRow
              key={member.userId}
              member={member}
              adding={form.addingId !== null}
              disabled={form.addingId !== null}
              threadId={threadId}
              onAdd={() => form.add(member)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
function InviteFields({ form }: { form: ReturnType<typeof useInviteState> }) {
  return (
    <>
      <Field name="invite-email" invalid={Boolean(form.error)}>
        <FieldLabel>Email address</FieldLabel>
        <Input
          type="email"
          value={form.email}
          onValueChange={value => form.setEmail(value)}
          placeholder="teammate@company.com"
        />
      </Field>
      {form.error ? (
        <p className="shell-form-error" role="alert">
          {form.error}
        </p>
      ) : null}
      <div className="shell-modal-actions">
        <DialogClose>Cancel</DialogClose>
        <Button
          data-variant="solid"
          disabled={form.busy || !form.email.trim()}
          onClick={form.submit}
        >
          {form.busy ? "Creating…" : "Create invite link"}
        </Button>
      </div>
    </>
  );
}

function InviteBody({
  success,
  inviteUrl,
  members,
  threadId,
  form,
}: {
  success: boolean;
  inviteUrl: string;
  members: IMemberForm;
  threadId: string;
  form: ReturnType<typeof useInviteState>;
}) {
  if (success) return <InviteSuccess inviteUrl={inviteUrl} />;
  return (
    <>
      <WorkspaceMemberPicker form={members} threadId={threadId} />
      <div className="shell-invite-divider" />
      <section className="shell-invite-new">
        <div className="shell-invite-section-head">
          <strong>Invite someone new</strong>
          <span>Creates a link</span>
        </div>
        <InviteFields form={form} />
      </section>
    </>
  );
}

type IInviteDialogProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (email: string) => Promise<IInviteSubmitResult>;
  transport: IShellTransport;
  workspaceId: string;
  threadId: string;
  existingMemberIds: readonly string[];
  currentUserId: string;
  onMemberAdded: () => void;
};

export function InviteDialog({
  open,
  onClose,
  onSubmit,
  transport,
  workspaceId,
  threadId,
  existingMemberIds,
  currentUserId,
  onMemberAdded,
}: IInviteDialogProps) {
  const form = useInviteState(onSubmit);
  const members = useAvailableMembers(
    open,
    transport,
    workspaceId,
    threadId,
    existingMemberIds,
    currentUserId,
    onMemberAdded,
  );
  const success = Boolean(form.inviteUrl);
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="shell-dialog-backdrop" />
      <DialogContent className="shell-dialog shell-invite-dialog">
        <InviteHeader />
        <InviteBody
          success={success}
          inviteUrl={form.inviteUrl}
          members={members}
          threadId={threadId}
          form={form}
        />
      </DialogContent>
    </Dialog>
  );
}
