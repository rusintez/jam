import type {
  IInviteInput,
  IInviteSummary,
  IMeResponse,
  ISendMessageInput,
  ISendMessageResult,
  IThreadEvent,
  IThreadMessage,
  IThreadSnapshot,
  IThreadSummary,
  IWorkspaceEvent,
  IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import {
  createFixtureData,
  type IFixtureData,
  type IFixtureMode,
} from "./fixture-data";
import { scheduleFixtureRun, type IFixtureSchedule } from "./fixture-run";
import { applyFixtureMessageSummary } from "./fixture-summary";
import type { IShellTransport } from "./types";

export type IFixtureTransportOptions = {
  mode?: IFixtureMode;
  autoRespond?: boolean;
  schedule?: IFixtureSchedule;
};

type IThreadListener = (event: IThreadEvent) => void;
type IWorkspaceListener = (event: IWorkspaceEvent) => void;

class FixtureTransport implements IShellTransport {
  private data: IFixtureData;
  private readonly listeners = new Map<string, Set<IThreadListener>>();
  private readonly workspaceListeners = new Map<
    string,
    Set<IWorkspaceListener>
  >();
  private readonly events = new Map<string, IThreadEvent[]>();
  private readonly canceledRuns = new Set<string>();
  private readonly schedule: IFixtureSchedule;
  private readonly autoRespond: boolean;
  private counter = 0;

  constructor(options: IFixtureTransportOptions = {}) {
    this.data = createFixtureData(options.mode ?? "principal");
    this.autoRespond = options.autoRespond ?? true;
    this.schedule =
      options.schedule ??
      ((callback, delay) => {
        globalThis.setTimeout(callback, delay);
      });
  }

  setMode(mode: IFixtureMode) {
    this.data = createFixtureData(mode);
    this.events.clear();
    this.canceledRuns.clear();
  }

  getMode(): IFixtureMode {
    return this.data.mode;
  }

  async getMe(): Promise<IMeResponse> {
    return this.data.me;
  }

  async listWorkspace(workspaceId: string): Promise<IWorkspaceHome> {
    const home = this.data.workspaces[workspaceId];
    if (!home) throw new Error("Workspace not found");
    return home;
  }

  async getThreadSnapshot(threadId: string): Promise<IThreadSnapshot> {
    this.assertThreadAccess(threadId);
    const thread = this.requireThread(threadId);
    return {
      thread: thread.summary,
      seq: this.lastSeq(threadId),
      messages: [...thread.messages],
      runs: [...thread.runs],
      resourceLinks: [...thread.links],
      presence: [
        {
          userId: this.data.me.user.id,
          name: this.data.me.user.name,
          picture: this.data.me.user.picture,
          color: "#6d5efc",
        },
      ],
    };
  }

  async sendMessage(
    threadId: string,
    input: ISendMessageInput,
  ): Promise<ISendMessageResult> {
    this.assertThreadAccess(threadId);
    const thread = this.requireThread(threadId);
    if (thread.summary.readOnly) throw new Error("Thread is read-only");
    if (
      thread.summary.kind === "cos" &&
      !this.isPrincipalInWorkspace(thread.summary.workspaceId)
    ) {
      throw new Error("Forbidden");
    }
    const seq = this.lastSeq(threadId) + 1;
    const messageId = `m-${threadId}-${seq}-${++this.counter}`;
    const message: IThreadMessage = {
      id: messageId,
      threadId,
      seq,
      authorKind: "user",
      authorId: this.data.me.user.id,
      authorName: this.data.me.user.name,
      authorPicture: this.data.me.user.picture,
      parts: input.parts,
      runId: null,
      clientMutationId: input.clientMutationId,
      createdAt: Date.now(),
    };
    thread.messages.push(message);
    this.updateThreadSummary(threadId, message);
    this.emitThread(threadId, { seq, type: "message.created", message });
    if (this.autoRespond) {
      this.startFixtureRun(threadId, seq + 1);
    }
    return { clientMutationId: input.clientMutationId, messageId, seq };
  }

  async createThread(input: {
    workspaceId: string;
    projectId?: string | null;
    title: string;
    readOnly?: boolean;
    sandboxIds?: string[];
  }): Promise<IThreadSummary> {
    if (!this.isPrincipalInWorkspace(input.workspaceId)) {
      throw new Error("Forbidden");
    }
    const sandboxes = this.data.workspaces[input.workspaceId]?.sandboxes ?? [];
    const chosen = input.sandboxIds ?? (sandboxes[0] ? [sandboxes[0].id] : []);
    const summary = this.newThreadSummary(input);
    this.data.threads[summary.id] = {
      summary,
      messages: [],
      runs: [],
      links: sandboxes
        .filter(sandbox => chosen.includes(sandbox.id))
        .map(sandbox => ({
          threadId: summary.id,
          resourceId: sandbox.id,
          kind: "sandbox" as const,
          name: sandbox.name,
          access: { inspect: true, use: true, write: true },
          addedBy: this.data.me.user.id,
          isDefault: sandbox.isDefault,
          status: sandbox.status,
        })),
    };
    const home = this.data.workspaces[input.workspaceId];
    if (home) home.threads = [...home.threads, summary];
    this.emitWorkspace(input.workspaceId, {
      type: "thread.updated",
      thread: summary,
    });
    return summary;
  }

  private newThreadSummary(input: {
    workspaceId: string;
    projectId?: string | null;
    title: string;
    readOnly?: boolean;
  }): IThreadSummary {
    return {
      id: `t-new-${++this.counter}`,
      workspaceId: input.workspaceId,
      projectId: input.projectId ?? null,
      kind: "thread",
      title: input.title,
      readOnly: input.readOnly ?? false,
      createdBy: this.data.me.user.id,
      lastMessageAt: null,
      lastSummary: null,
      lastAuthorName: null,
      collaborators: [
        {
          userId: this.data.me.user.id,
          name: this.data.me.user.name,
          picture: this.data.me.user.picture,
        },
      ],
      createdAt: Date.now(),
    };
  }

  async createSandbox(workspaceId: string, name: string) {
    if (!this.isPrincipalInWorkspace(workspaceId)) throw new Error("Forbidden");
    const home = this.data.workspaces[workspaceId];
    if (!home) throw new Error("Workspace not found");
    if (
      home.sandboxes.some(
        item => item.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new Error("A sandbox with that name already exists");
    }
    const sandbox = {
      id: `sb-${++this.counter}`,
      name,
      isDefault: home.sandboxes.length === 0,
      status: "ready",
    };
    home.sandboxes = [...home.sandboxes, sandbox];
    return sandbox;
  }

  async linkSandboxToThread(threadId: string, sandboxId: string) {
    const thread = this.requireThread(threadId);
    if (!this.isPrincipalInWorkspace(thread.summary.workspaceId)) {
      throw new Error("Forbidden");
    }
    if (thread.summary.readOnly) throw new Error("Thread is read-only");
    const home = this.data.workspaces[thread.summary.workspaceId];
    const sandbox = home?.sandboxes.find(item => item.id === sandboxId);
    if (!sandbox) throw new Error("Unknown sandbox");
    if (thread.links.some(link => link.resourceId === sandboxId)) return;
    thread.links.push({
      threadId,
      resourceId: sandbox.id,
      kind: "sandbox",
      name: sandbox.name,
      access: { inspect: true, use: true, write: true },
      addedBy: this.data.me.user.id,
      isDefault: sandbox.isDefault,
      status: sandbox.status,
    });
  }

  async inviteToThread(input: IInviteInput): Promise<IInviteSummary> {
    const thread = this.requireThread(input.threadId);
    if (!this.isPrincipalInWorkspace(thread.summary.workspaceId)) {
      throw new Error("Forbidden");
    }
    if (thread.summary.readOnly) throw new Error("Thread is read-only");
    return {
      id: `invite-${++this.counter}`,
      threadId: input.threadId,
      email: input.email,
      status: "pending",
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
  }

  async cancelRun(threadId: string, runId: string): Promise<void> {
    this.canceledRuns.add(runId);
    const thread = this.requireThread(threadId);
    const run = thread.runs.find(item => item.id === runId);
    if (!run || run.status !== "running") return;
    run.status = "aborted";
    run.finishedAt = Date.now();
    const seq = this.lastSeq(threadId) + 1;
    this.emitThread(threadId, {
      seq,
      type: "run.aborted",
      runId,
      finishedAt: run.finishedAt,
    });
  }

  subscribeWorkspace(
    workspaceId: string,
    onEvent: IWorkspaceListener,
  ): () => void {
    const set =
      this.workspaceListeners.get(workspaceId) ?? new Set<IWorkspaceListener>();
    set.add(onEvent);
    this.workspaceListeners.set(workspaceId, set);
    return () => set.delete(onEvent);
  }

  subscribeThread(
    threadId: string,
    after: number,
    onEvent: IThreadListener,
  ): () => void {
    const set = this.listeners.get(threadId) ?? new Set<IThreadListener>();
    set.add(onEvent);
    this.listeners.set(threadId, set);
    for (const event of this.events.get(threadId) ?? []) {
      if (event.seq > after) onEvent(event);
    }
    return () => set.delete(onEvent);
  }

  private isPrincipalInWorkspace(workspaceId: string) {
    if (!this.data.me.isPrincipal) return false;
    return this.data.workspaces[workspaceId]?.role === "principal";
  }

  private assertThreadAccess(threadId: string) {
    if (this.data.me.isPrincipal) return;
    if (!this.data.memberThreadIds.member.includes(threadId)) {
      throw new Error("Forbidden");
    }
  }

  private requireThread(threadId: string) {
    const thread = this.data.threads[threadId];
    if (!thread) throw new Error("Thread not found");
    return thread;
  }

  private lastSeq(threadId: string) {
    const thread = this.data.threads[threadId];
    const messageSeq = (thread?.messages ?? []).reduce(
      (max, message) => Math.max(max, message.seq),
      0,
    );
    const eventSeq = (this.events.get(threadId) ?? []).reduce(
      (max, event) => Math.max(max, event.seq),
      0,
    );
    return Math.max(messageSeq, eventSeq);
  }

  private updateThreadSummary(threadId: string, message: IThreadMessage) {
    applyFixtureMessageSummary(
      this.data,
      threadId,
      message,
      (workspaceId, event) => {
        this.emitWorkspace(workspaceId, event);
      },
    );
  }

  private emitThread(threadId: string, event: IThreadEvent) {
    const log = this.events.get(threadId) ?? [];
    log.push(event);
    this.events.set(threadId, log);
    for (const listener of this.listeners.get(threadId) ?? []) {
      listener(event);
    }
  }

  private emitWorkspace(workspaceId: string, event: IWorkspaceEvent) {
    for (const listener of this.workspaceListeners.get(workspaceId) ?? []) {
      listener(event);
    }
  }

  private startFixtureRun(threadId: string, startSeq: number) {
    const runId = `run-fixture-${++this.counter}`;
    const thread = this.requireThread(threadId);
    let seq = startSeq;
    scheduleFixtureRun({
      threadId,
      thread,
      runId,
      schedule: this.schedule,
      isCanceled: id => this.canceledRuns.has(id),
      nextSeq: () => seq++,
      emit: event => this.emitThread(threadId, event),
      updateSummary: (id, message) => this.updateThreadSummary(id, message),
    });
  }
}

export const createFixtureTransport = (
  options: IFixtureTransportOptions = {},
) => new FixtureTransport(options);
