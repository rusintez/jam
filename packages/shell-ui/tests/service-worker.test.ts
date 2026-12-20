import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { it } from "vitest";

const source = readFileSync(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);

type IWorkerWindow = {
  url: string;
  focus?: () => Promise<unknown>;
  navigate?: (url: string) => Promise<unknown>;
};

type INotification = {
  title: string;
  options: {
    data?: Record<string, unknown>;
  } & Record<string, unknown>;
};

const createWorkerSelf = (
  windows: IWorkerWindow[],
  notifications: INotification[],
  opened: string[],
) => ({
  location: { origin: "https://breezy.zsx.app" },
  addEventListener: () => undefined,
  skipWaiting: () => Promise.resolve(),
  registration: {
    showNotification: (title: string, options: INotification["options"]) => {
      notifications.push({ title, options });
      return Promise.resolve();
    },
  },
  clients: {
    matchAll: () => Promise.resolve(windows),
    openWindow: (url: string) => {
      opened.push(url);
      return Promise.resolve(null);
    },
  },
});

const createWorker = (windows: IWorkerWindow[]) => {
  const listeners = new Map<string, Array<(event: never) => void>>();
  const notifications: INotification[] = [];
  const opened: string[] = [];
  const self = {
    ...createWorkerSelf(windows, notifications, opened),
    addEventListener: (type: string, listener: (event: never) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
  };
  runInNewContext(source, { self, URL, URLSearchParams, Promise, console });
  const dispatch = async (type: string, event: Record<string, unknown>) => {
    let pending: Promise<unknown> = Promise.resolve();
    const wrapped = {
      ...event,
      waitUntil: (promise: Promise<unknown>) => {
        pending = promise;
      },
    };
    for (const listener of listeners.get(type) ?? []) {
      listener(wrapped as never);
    }
    await pending;
  };
  return { notifications, opened, dispatch };
};

const pushEvent = (payload: unknown) => ({
  data: { json: () => payload },
});

const clickEvent = (data: Record<string, unknown>) => ({
  notification: { close: () => undefined, data },
});

it("stores and opens the pushed comment URL in an existing client", async () => {
  const navigated: string[] = [];
  const worker = createWorker([
    {
      url: "https://breezy.zsx.app/a/ws-old/inbox",
      focus: async () => undefined,
      navigate: async (url: string) => {
        navigated.push(url);
      },
    },
  ]);
  const target =
    "/a/ws-2/threads/t-1?studio=1&artifact=art-1&studioVersion=ver-2&comment=c-1";
  await worker.dispatch(
    "push",
    pushEvent({
      title: "New comment",
      url: target,
      workspaceId: "ws-2",
      threadId: "t-1",
      artifactId: "art-1",
      versionId: "ver-2",
      commentId: "c-1",
    }),
  );
  assert.equal(worker.notifications[0]?.options.data?.url, target);
  const expected = `https://breezy.zsx.app${target}`;
  await worker.dispatch(
    "notificationclick",
    clickEvent(
      worker.notifications[0]?.options.data as Record<string, unknown>,
    ),
  );
  assert.deepEqual(navigated, [expected]);
  assert.deepEqual(worker.opened, []);
});

it("rebuilds the Studio comment link when only metadata is present", async () => {
  const worker = createWorker([
    {
      url: "https://breezy.zsx.app/a/ws-1/inbox",
      focus: async () => undefined,
      navigate: async () => {
        throw new Error("navigation failed");
      },
    },
  ]);
  await worker.dispatch(
    "notificationclick",
    clickEvent({
      workspaceId: "ws-2",
      threadId: "t-1",
      artifactId: "art-1",
      versionId: "ver-2",
      commentId: "c-1",
    }),
  );
  assert.deepEqual(worker.opened, [
    "https://breezy.zsx.app/a/ws-2/threads/t-1?studio=1&artifact=art-1&studioVersion=ver-2&comment=c-1",
  ]);
});

it("rejects protocol-relative targets from push payloads", async () => {
  const worker = createWorker([]);
  await worker.dispatch(
    "push",
    pushEvent({ url: "//evil.example/path", title: "Bad link" }),
  );
  assert.equal(worker.notifications[0]?.options.data?.url, "/");
});

it("shows push titles and bodies as plain text", async () => {
  const worker = createWorker([]);
  await worker.dispatch(
    "push",
    pushEvent({
      title: "## Release **notes**",
      body: "# Changes\n- **Fixed** [login](https://example.com) `now`",
      url: "/",
    }),
  );
  assert.equal(worker.notifications[0]?.title, "Release notes");
  assert.equal(
    worker.notifications[0]?.options.body,
    "Changes Fixed login now",
  );
});
