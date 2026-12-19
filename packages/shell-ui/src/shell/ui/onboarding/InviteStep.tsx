import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  IInviteSummary,
  IOnboardingStep,
  IOnboardingTopic,
  IProject,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceTeam,
} from "@uikit/shell-api/contracts";
import { CheckIcon, CopyIcon } from "lucide-react";
import { shareableThreads } from "../../engine/onboarding";
import { copyText } from "../../engine/clipboard";
import { Avatar } from "../avatar";
import { useOnboarding } from "./OnboardingProvider";

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const expiryLabel = (timestamp: number) => {
  try {
    return new Date(timestamp).toLocaleDateString();
  } catch {
    return "in 7 days";
  }
};

const useThreadSnapshot = (threadId: string) => {
  const { transport } = useOnboarding();
  const [loaded, setLoaded] = React.useState<{
    threadId: string;
    snapshot: IThreadSnapshot;
  } | null>(null);
  React.useEffect(() => {
    let alive = true;
    if (!threadId) return;
    void transport
      .getThreadSnapshot(threadId)
      .then(snapshot => {
        if (alive) setLoaded({ threadId, snapshot });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [threadId, transport]);
  return loaded?.threadId === threadId ? loaded.snapshot : null;
};

function ThreadPicker({
  threads,
  projects,
  selectedId,
  onSelect,
}: {
  threads: IThreadSummary[];
  projects: IProject[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <Field>
      <FieldLabel>Share with a writable thread</FieldLabel>
      <Select
        items={threads.map(thread => ({
          value: thread.id,
          label: thread.title,
        }))}
        value={selectedId}
        onValueChange={value => onSelect(value ?? "")}
      >
        <SelectTrigger aria-label="Thread to share">
          <SelectValue placeholder="Choose a thread" />
        </SelectTrigger>
        <SelectContent>
          {threads.map(thread => (
            <SelectItem key={thread.id} value={thread.id}>
              {thread.title}
              {thread.projectId
                ? ` · ${projects.find(project => project.id === thread.projectId)?.name ?? "Project"}`
                : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function ProjectSelect({
  projects,
  value,
  onChange,
}: {
  projects: IProject[];
  value: string;
  onChange: (value: string) => void;
}) {
  const items = [
    { value: "none", label: "Unfiled" },
    ...projects.map(project => ({ value: project.id, label: project.name })),
  ];
  return (
    <Field>
      <FieldLabel>Project</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={next => onChange(next ?? "none")}
      >
        <SelectTrigger aria-label="Thread project">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function CreateThreadForm({
  projects,
  busy,
  onCreate,
}: {
  projects: IProject[];
  busy: boolean;
  onCreate: (title: string, projectId: string | null) => void;
}) {
  const [title, setTitle] = React.useState("Team updates");
  const [projectId, setProjectId] = React.useState("none");
  return (
    <div className="shell-onboarding-confirm">
      <strong>No writable shared thread yet</strong>
      <p>Create one, then invite people into it.</p>
      <Field>
        <FieldLabel>Thread title</FieldLabel>
        <Input
          name="onboarding-thread-title"
          value={title}
          onChange={event => setTitle(event.currentTarget.value)}
        />
      </Field>
      <ProjectSelect
        projects={projects}
        value={projectId}
        onChange={setProjectId}
      />
      <div className="shell-onboarding-actions">
        <Button
          variant="default"
          disabled={busy || !title.trim()}
          onClick={() =>
            onCreate(title.trim(), projectId === "none" ? null : projectId)
          }
        >
          {busy ? "Creating…" : "Create a thread"}
        </Button>
      </div>
    </div>
  );
}

function ThreadHistory({ snapshot }: { snapshot: IThreadSnapshot | null }) {
  if (!snapshot) {
    return <p className="shell-field-hint">Loading thread history…</p>;
  }
  const names = snapshot.thread.collaborators.map(person => person.name);
  return (
    <p className="shell-onboarding-note">
      Already has access: {names.length > 0 ? names.join(", ") : "you"}.
      Existing history: {snapshot.messages.length} messages ·{" "}
      {snapshot.resourceLinks.length} linked resources. Adding people shows them
      this history and resource exposure.
    </p>
  );
}

function MemberCandidate({
  member,
  added,
  adding,
  disabled,
  onAdd,
}: {
  member: IWorkspaceTeam["members"][number];
  added: boolean;
  adding: boolean;
  disabled: boolean;
  onAdd: () => void;
}) {
  return (
    <article className="shell-invite-member">
      <Avatar name={member.name || member.email} small />
      <div className="shell-invite-member-copy">
        <strong>{member.name || member.email}</strong>
        <span>{member.email}</span>
      </div>
      <Button variant="default" disabled={added || disabled} onClick={onAdd}>
        {adding ? "Adding…" : added ? "Added" : "Add"}
      </Button>
    </article>
  );
}

function ExistingMemberList({
  team,
  snapshot,
  selectedId,
  addedIds,
  addingId,
  onAdd,
}: {
  team: IWorkspaceTeam | null;
  snapshot: IThreadSnapshot | null;
  selectedId: string;
  addedIds: Set<string>;
  addingId: string | null;
  onAdd: (userId: string) => void;
}) {
  if (!team) return <p className="shell-field-hint">Loading members…</p>;
  const existing = new Set(
    (snapshot?.thread.collaborators ?? []).map(item => item.userId),
  );
  const candidates = team.members.filter(
    member => !existing.has(member.userId) && member.role !== "principal",
  );
  if (candidates.length === 0) {
    return (
      <p className="shell-field-hint">
        Everyone in this workspace already has access.
      </p>
    );
  }
  return (
    <div className="shell-invite-member-list">
      {candidates.map(member => (
        <MemberCandidate
          key={member.userId}
          member={member}
          added={addedIds.has(member.userId)}
          adding={addingId === member.userId}
          disabled={addingId !== null || !selectedId}
          onAdd={() => onAdd(member.userId)}
        />
      ))}
    </div>
  );
}

function InviteLinkPanel({
  invite,
  copied,
  copyFailed,
  onCopy,
  onAnother,
}: {
  invite: IInviteSummary;
  copied: boolean;
  copyFailed: boolean;
  onCopy: () => void;
  onAnother: () => void;
}) {
  return (
    <div className="shell-onboarding-confirm">
      <strong>Share invite link</strong>
      <p>
        Anyone signed in with this link can join this thread until{" "}
        {expiryLabel(invite.expiresAt)} or until it is revoked. No automatic
        delivery.
      </p>
      <Field>
        <FieldLabel>Invite link</FieldLabel>
        <Input
          value={invite.acceptUrl ?? ""}
          readOnly
          onFocus={event => event.currentTarget.select()}
        />
      </Field>
      <div className="shell-onboarding-actions">
        <Button onClick={onCopy}>
          {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
          {copied ? "Link copied" : "Copy link"}
        </Button>
        <Button onClick={onAnother}>Invite another thread</Button>
      </div>
      <LinkCopyStatus copied={copied} copyFailed={copyFailed} />
    </div>
  );
}

function LinkCopyStatus({
  copied,
  copyFailed,
}: {
  copied: boolean;
  copyFailed: boolean;
}) {
  if (copyFailed) {
    return (
      <p role="alert" className="shell-form-error">
        Could not copy automatically. Select and copy the link above.
      </p>
    );
  }
  if (copied) {
    return (
      <p role="status" className="shell-form-success">
        Link copied. Revoke it in Account settings → Team overview.
      </p>
    );
  }
  return (
    <p className="shell-field-hint">
      You can revoke links later in Account settings → Team overview.
    </p>
  );
}

const fetchShareableThreads = async (
  transport: ReturnType<typeof useOnboarding>["transport"],
  api: ReturnType<typeof useOnboarding>["api"],
  workspaceId: string,
) => {
  const home = await transport.listWorkspace(workspaceId);
  api.setHome(home);
  return shareableThreads(home.threads);
};

const useThreadOptions = (
  workspaceId: string,
  setSelectedId: React.Dispatch<React.SetStateAction<string>>,
  setError: (message: string) => void,
) => {
  const { transport, api } = useOnboarding();
  const [threads, setThreads] = React.useState<IThreadSummary[] | null>(null);
  const [team, setTeam] = React.useState<IWorkspaceTeam | null>(null);
  React.useEffect(() => {
    let alive = true;
    void fetchShareableThreads(transport, api, workspaceId)
      .then(next => {
        if (!alive) return;
        setThreads(next);
        setSelectedId(current => current || next[0]?.id || "");
      })
      .catch(() => undefined);
    void transport
      .getWorkspaceTeam?.(workspaceId)
      .then(next => {
        if (alive) setTeam(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [api, setSelectedId, transport, workspaceId]);
  const verify = async (selectedId: string) => {
    if (!selectedId) return false;
    const fresh = await fetchShareableThreads(
      transport,
      api,
      workspaceId,
    ).catch(() => null);
    if (fresh?.some(thread => thread.id === selectedId)) return true;
    setSelectedId("");
    setError("That thread changed or is no longer writable. Choose another.");
    return false;
  };
  return { threads, setThreads, team, verify };
};

const useCreateThread = (
  workspaceId: string,
  setThreads: React.Dispatch<React.SetStateAction<IThreadSummary[] | null>>,
  setSelectedId: React.Dispatch<React.SetStateAction<string>>,
  setError: (message: string) => void,
) => {
  const { transport, api } = useOnboarding();
  const [creating, setCreating] = React.useState(false);
  const createThread = async (title: string, projectId: string | null) => {
    if (creating || !transport.createThread) return;
    setCreating(true);
    setError("");
    try {
      const created = await transport.createThread({
        workspaceId,
        projectId,
        title,
      });
      api.applyAccountEvent({ type: "thread.updated", thread: created });
      setThreads(current => [...(current ?? []), created]);
      setSelectedId(created.id);
    } catch (cause) {
      setError(errorText(cause, "Could not create thread"));
    } finally {
      setCreating(false);
    }
  };
  return { creating, createThread };
};

const useMemberAdd = (
  selectedId: string,
  verify: (id: string) => Promise<boolean>,
  setError: (message: string) => void,
) => {
  const { transport } = useOnboarding();
  const [addedIds, setAddedIds] = React.useState<Set<string>>(new Set());
  const [addingId, setAddingId] = React.useState<string | null>(null);
  const addMember = async (userId: string) => {
    if (addingId || !transport.addThreadMember) return;
    setAddingId(userId);
    setError("");
    try {
      if (!(await verify(selectedId))) return;
      await transport.addThreadMember(selectedId, userId);
      setAddedIds(current => new Set([...current, userId]));
    } catch (cause) {
      setError(errorText(cause, "Could not add member"));
    } finally {
      setAddingId(null);
    }
  };
  return { addedIds, addingId, addMember };
};

const useInviteLink = (
  selectedId: string,
  verify: (id: string) => Promise<boolean>,
  setError: (message: string) => void,
) => {
  const { transport } = useOnboarding();
  const [state, setState] = React.useState<{
    link: IInviteSummary | null;
    copied: boolean;
    copyFailed: boolean;
    creating: boolean;
  }>({ link: null, copied: false, copyFailed: false, creating: false });
  const patch = (next: Partial<typeof state>) =>
    setState(current => ({ ...current, ...next }));
  const createLink = async () => {
    if (state.creating || !transport.inviteToThread) return;
    patch({ creating: true });
    setError("");
    try {
      if (!(await verify(selectedId))) return;
      const link = await transport.inviteToThread({
        threadId: selectedId,
        role: "member",
      });
      patch({ link, copied: false, copyFailed: false });
    } catch (cause) {
      setError(errorText(cause, "Could not create invite link"));
    } finally {
      patch({ creating: false });
    }
  };
  const copyLink = async () => {
    if (!state.link?.acceptUrl) return;
    const ok = await copyText(state.link.acceptUrl);
    patch({ copied: ok, copyFailed: !ok });
  };
  const reset = () => patch({ link: null, copied: false, copyFailed: false });
  return { ...state, createLink, copyLink, reset };
};

function CreateLinkPanel({
  controller,
  selectedId,
}: {
  controller: IInviteController;
  selectedId: string;
}) {
  return (
    <div className="shell-onboarding-confirm">
      <strong>Create invite link</strong>
      <p>
        Anyone signed in with the link can join this thread until expiry or
        revocation. You choose when to copy or share it.
      </p>
      <div className="shell-onboarding-actions">
        <Button
          variant="default"
          disabled={controller.busy || !selectedId}
          onClick={() => void controller.createLink()}
        >
          {controller.busy ? "Creating…" : "Create invite link"}
        </Button>
      </div>
    </div>
  );
}

function InviteSelection({
  controller,
  projects,
  selectedId,
  snapshot,
}: {
  controller: IInviteController;
  projects: IProject[];
  selectedId: string;
  snapshot: IThreadSnapshot | null;
}) {
  return (
    <>
      <ThreadPicker
        threads={controller.threads ?? []}
        projects={projects}
        selectedId={selectedId}
        onSelect={controller.selectThread}
      />
      <ThreadHistory snapshot={snapshot} />
      <section className="shell-invite-members">
        <div className="shell-invite-section-head">
          <strong>Add</strong>
          <span>Existing teammates get access now</span>
        </div>
        <ExistingMemberList
          team={controller.team}
          snapshot={snapshot}
          selectedId={selectedId}
          addedIds={controller.addedIds}
          addingId={controller.addingId}
          onAdd={userId => void controller.addMember(userId)}
        />
      </section>
      <CreateLinkPanel controller={controller} selectedId={selectedId} />
    </>
  );
}

function InviteBody({
  controller,
  projects,
  selectedId,
  snapshot,
}: {
  controller: IInviteController;
  projects: IProject[];
  selectedId: string;
  snapshot: IThreadSnapshot | null;
}) {
  if (controller.threads === null) {
    return <p role="status">Loading threads…</p>;
  }
  if (controller.link) {
    return (
      <InviteLinkPanel
        invite={controller.link}
        copied={controller.copied}
        copyFailed={controller.copyFailed}
        onCopy={() => void controller.copyLink()}
        onAnother={controller.inviteAnother}
      />
    );
  }
  if (controller.threads.length === 0) {
    return (
      <CreateThreadForm
        projects={projects}
        busy={controller.busy}
        onCreate={(title, projectId) =>
          void controller.createThread(title, projectId)
        }
      />
    );
  }
  return (
    <InviteSelection
      controller={controller}
      projects={projects}
      selectedId={selectedId}
      snapshot={snapshot}
    />
  );
}

const useInviteController = (
  workspaceId: string,
  selectedId: string,
  setSelectedId: React.Dispatch<React.SetStateAction<string>>,
) => {
  const [error, setError] = React.useState("");
  const options = useThreadOptions(workspaceId, setSelectedId, setError);
  const creator = useCreateThread(
    workspaceId,
    options.setThreads,
    setSelectedId,
    setError,
  );
  const members = useMemberAdd(selectedId, options.verify, setError);
  const link = useInviteLink(selectedId, options.verify, setError);
  const selectThread = (id: string) => {
    setSelectedId(id);
    link.reset();
    setError("");
  };
  const inviteAnother = () => {
    link.reset();
    setSelectedId("");
  };
  return {
    threads: options.threads,
    team: options.team,
    ...members,
    ...link,
    busy: creator.creating || members.addingId !== null || link.creating,
    error,
    selectThread,
    inviteAnother,
    createThread: creator.createThread,
  };
};

type IInviteController = ReturnType<typeof useInviteController>;

const advanceInvite = async (input: {
  busy: boolean;
  selectedId: string;
  activeThreadId: string | null;
  next: IOnboardingStep;
  skipped: readonly IOnboardingTopic[];
  onChooseThread: (threadId: string | null) => void;
  save: ReturnType<typeof useOnboarding>["save"];
  onContinue: () => void;
}) => {
  if (input.busy) return;
  input.onChooseThread(input.selectedId || input.activeThreadId || null);
  const skipped: IOnboardingTopic[] = input.selectedId
    ? input.skipped.filter(topic => topic !== "invite")
    : Array.from(new Set<IOnboardingTopic>([...input.skipped, "invite"]));
  const ok = await input.save({
    step: input.next,
    status: "in_progress",
    skipped,
  });
  if (ok) input.onContinue();
};

function InviteFooter({
  selectedId,
  activeThreadId,
  next,
  onContinue,
  onChooseThread,
}: {
  selectedId: string;
  activeThreadId: string | null;
  next: IOnboardingStep;
  onContinue: () => void;
  onChooseThread: (threadId: string | null) => void;
}) {
  const { record, save, busy } = useOnboarding();
  return (
    <div className="shell-onboarding-actions">
      <Button
        variant="default"
        disabled={busy}
        onClick={() =>
          void advanceInvite({
            busy,
            selectedId,
            activeThreadId,
            next,
            skipped: record ? record.skipped : [],
            onChooseThread,
            save,
            onContinue,
          })
        }
      >
        Continue
      </Button>
    </div>
  );
}

export function InviteStep({
  workspaceId,
  projects,
  activeThreadId,
  next,
  onContinue,
  onChooseThread,
}: {
  workspaceId: string;
  projects: IProject[];
  activeThreadId: string | null;
  next: IOnboardingStep;
  onContinue: () => void;
  onChooseThread: (threadId: string | null) => void;
}) {
  const [selectedId, setSelectedId] = React.useState("");
  const controller = useInviteController(
    workspaceId,
    selectedId,
    setSelectedId,
  );
  const snapshot = useThreadSnapshot(selectedId);
  return (
    <div className="shell-onboarding-step">
      <h3>Invite teammates</h3>
      <p className="shell-onboarding-lead">
        Pick a writable thread to share. CoS and read-only threads are excluded.
        You can skip this and invite people later.
      </p>
      {controller.error ? (
        <p role="alert" className="shell-form-error">
          {controller.error}
        </p>
      ) : null}
      <InviteBody
        controller={controller}
        projects={projects}
        selectedId={selectedId}
        snapshot={snapshot}
      />
      <InviteFooter
        selectedId={selectedId}
        activeThreadId={activeThreadId}
        next={next}
        onContinue={onContinue}
        onChooseThread={onChooseThread}
      />
    </div>
  );
}
