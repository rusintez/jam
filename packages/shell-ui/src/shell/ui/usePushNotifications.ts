import * as React from "react";
import type { IShellTransport } from "../transport/types";

type IPushState = {
  supported: boolean;
  configured: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  needsIosInstall: boolean;
};

const needsIosInstall = () => {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return false;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
};

const initialSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

const urlBase64ToUint8Array = (value: string) => {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4));
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/") + pad;
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Notification request failed";

const registerWorker = async () => {
  const registration = await navigator.serviceWorker.register("/sw.js", {
    updateViaCache: "none",
  });
  await navigator.serviceWorker.ready;
  return registration;
};

const currentSubscription = async () => {
  const registration = await registerWorker();
  return registration.pushManager.getSubscription();
};

const subscriptionPayload = (
  subscription: PushSubscription,
): { endpoint: string; keys: { p256dh: string; auth: string } } => {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!subscription.endpoint || !p256dh || !auth) {
    throw new Error("Push subscription is incomplete");
  }
  return { endpoint: subscription.endpoint, keys: { p256dh, auth } };
};

const readPushContext = async (transport: IShellTransport | undefined) => {
  const registration = await registerWorker();
  const config = transport?.getPushConfig
    ? await transport.getPushConfig()
    : { enabled: false, publicKey: null };
  const permission = Notification.permission;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription && config.enabled && transport?.subscribePush) {
    await transport
      .subscribePush(subscriptionPayload(subscription))
      .catch(() => undefined);
  }
  return { config, permission, subscription };
};

const loadInitialState = async (
  transport: IShellTransport | undefined,
): Promise<IPushState> => {
  try {
    const context = await readPushContext(transport);
    return {
      supported: true,
      configured: context.config.enabled,
      permission: context.permission,
      subscribed:
        Boolean(context.subscription) && context.permission === "granted",
      needsIosInstall: false,
    };
  } catch {
    return {
      supported: true,
      configured: false,
      permission: Notification.permission,
      subscribed: false,
      needsIosInstall: false,
    };
  }
};

const usePushInit = (
  transport: IShellTransport | undefined,
  setState: React.Dispatch<React.SetStateAction<IPushState>>,
) => {
  React.useEffect(() => {
    if (!initialSupported()) return;
    let alive = true;
    void loadInitialState(transport).then(next => {
      if (alive) setState(next);
    });
    return () => {
      alive = false;
    };
  }, [setState, transport]);
};

const requestPermission = async () => {
  if (!initialSupported())
    throw new Error("Notifications are not supported here");
  const permission =
    Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;
  if (permission !== "granted") {
    throw new Error("Notifications permission was not granted");
  }
  return permission;
};

const ensureSubscription = async (publicKey: string) => {
  const registration = await registerWorker();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }
  return subscription;
};

const enableAction = async (
  transport: IShellTransport | undefined,
  setState: React.Dispatch<React.SetStateAction<IPushState>>,
) => {
  if (!transport?.getPushConfig || !transport.subscribePush) {
    throw new Error("Notifications are not available");
  }
  const permission = await requestPermission();
  setState(current => ({ ...current, permission }));
  const config = await transport.getPushConfig();
  if (!config.enabled || !config.publicKey) {
    throw new Error("Push notifications are not configured on the server");
  }
  const subscription = await ensureSubscription(config.publicKey);
  await transport.subscribePush(subscriptionPayload(subscription));
  setState(current => ({
    ...current,
    supported: true,
    configured: true,
    permission: "granted",
    subscribed: true,
    needsIosInstall: false,
  }));
};

const disableAction = async (
  transport: IShellTransport | undefined,
  setState: React.Dispatch<React.SetStateAction<IPushState>>,
) => {
  const subscription = await currentSubscription();
  if (subscription) {
    await transport
      ?.unsubscribePush?.(subscription.endpoint)
      .catch(() => undefined);
    await subscription.unsubscribe();
  }
  setState(current => ({ ...current, subscribed: false }));
};

export const usePushNotifications = (
  transport: IShellTransport | undefined,
  onError: (message: string) => void,
  workspaceId?: string | null,
) => {
  const [state, setState] = React.useState<IPushState>({
    supported: initialSupported(),
    configured: false,
    permission: "default",
    subscribed: false,
    needsIosInstall: needsIosInstall(),
  });
  const [busy, setBusy] = React.useState(false);
  usePushInit(transport, setState);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      onError(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return {
    ...state,
    busy,
    enable: () => run(() => enableAction(transport, setState)),
    disable: () => run(() => disableAction(transport, setState)),
    test: () =>
      run(async () => {
        if (!transport?.testPush) return;
        const result = await transport.testPush(workspaceId ?? undefined);
        if (!result.configured) {
          throw new Error(
            "Push notifications are not configured on the server",
          );
        }
        if (result.sent === 0 && result.failed === 0) {
          throw new Error("Enable notifications on this device first");
        }
      }),
  };
};
