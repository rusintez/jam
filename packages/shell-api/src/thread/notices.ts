import type { Env } from "../env";

export type INoticeInput = {
  event: string;
  text: string;
  clientMutationId?: string;
};

export type IResourceNoticeAction =
  | "added"
  | "removed"
  | "updated"
  | "archived"
  | "deleted";

const RESOURCE_LABELS: Record<string, string> = {
  sandbox: "workspace",
  jam_board: "board",
  connector: "connector",
  site: "site",
  skill: "skill",
  design: "design",
  file: "file",
  mailbox: "mailbox",
  vault: "vault",
  secret: "secret",
  computer: "computer",
  other: "resource",
};

export const resourceNoticeText = (input: {
  actorName: string;
  action: IResourceNoticeAction;
  kind: string;
  name: string;
  nextName?: string;
}) => {
  const label = RESOURCE_LABELS[input.kind] ?? input.kind.replaceAll("_", " ");
  const quoted = `"${input.name}"`;
  if (input.action === "added") {
    return `${input.actorName} added ${label} ${quoted} to this thread`;
  }
  if (input.action === "removed") {
    return `${input.actorName} removed ${label} ${quoted} from this thread`;
  }
  if (input.action === "updated") {
    if (input.nextName && input.nextName !== input.name) {
      return `${input.actorName} renamed ${label} ${quoted} to "${input.nextName}"`;
    }
    return `${input.actorName} updated ${label} ${quoted}`;
  }
  if (input.action === "archived") {
    return `${input.actorName} archived ${label} ${quoted}`;
  }
  return `${input.actorName} deleted ${label} ${quoted}`;
};

export const appendThreadNotice = async (
  env: Env,
  threadId: string,
  input: INoticeInput,
) => {
  try {
    const stub = env.THREAD.get(env.THREAD.idFromName(`thread:${threadId}`));
    await stub.fetch("https://thread.internal/system-messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-shell-thread-id": threadId,
      },
      body: JSON.stringify({
        text: input.text,
        event: input.event,
        ...(input.clientMutationId
          ? { clientMutationId: input.clientMutationId }
          : {}),
      }),
    });
  } catch (error) {
    console.error("thread notice failed", error);
  }
};

export const appendThreadNotices = async (
  env: Env,
  threadIds: Iterable<string>,
  input: INoticeInput,
) => {
  const unique = new Set(threadIds);
  await Promise.all(
    [...unique].map(threadId => appendThreadNotice(env, threadId, input)),
  );
};
