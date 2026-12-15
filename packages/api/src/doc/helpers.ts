export type SocketAttachment = {
  clientId: string;
  userId: string;
  name: string;
  color: string;
  picture?: string;
  lastSeen: number;
  closed?: boolean;
};

export type SnapshotRow = {
  doc: string;
  positions: string;
  rev: number;
  updated_at: number;
};

export type ClientMessage = {
  t?: string;
  cursor?: unknown;
  editing?: unknown;
};

const PRESENCE_TTL_MS = 65_000;

const PRESENCE_COLORS = [
  "#e06b4f",
  "#c98a1a",
  "#4f9d69",
  "#3d82c4",
  "#8a63c7",
  "#c2548b",
];

const presenceColor = (value: string) => {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return PRESENCE_COLORS[Math.abs(hash) % PRESENCE_COLORS.length];
};

export const presenceName = (userId: string) => `Guest ${userId.slice(-4)}`;

export const presenceColorFor = presenceColor;

export const isPoint = (value: unknown): value is { x: number; y: number } => {
  if (!value || typeof value !== "object") return false;
  const point = value as { x?: unknown; y?: unknown };
  return Number.isFinite(point.x) && Number.isFinite(point.y);
};

export const decodeSnapshot = (row: SnapshotRow) => ({
  doc: JSON.parse(row.doc),
  positions: JSON.parse(row.positions),
});

export const presenceUsers = (sockets: WebSocket[], excludeUserId?: string) => {
  const now = Date.now();
  const online = sockets
    .map(socket => socket.deserializeAttachment() as SocketAttachment | null)
    .filter((attachment): attachment is SocketAttachment => {
      if (!attachment || attachment.closed) return false;
      if (!Number.isFinite(attachment.lastSeen)) return false;
      if (now - attachment.lastSeen > PRESENCE_TTL_MS) return false;
      return attachment.userId !== excludeUserId;
    });
  const unique = new Map<string, SocketAttachment>();
  for (const attachment of online) {
    if (!unique.has(attachment.userId)) {
      unique.set(attachment.userId, attachment);
    }
  }
  return Array.from(unique.values()).map(
    ({ clientId, userId, name, color, picture }) => ({
      clientId,
      userId,
      name,
      color,
      picture,
    }),
  );
};

export const parseClientMessage = (
  message: string | ArrayBuffer,
): ClientMessage | null => {
  if (typeof message !== "string") return null;
  try {
    return JSON.parse(message) as ClientMessage;
  } catch {
    return null;
  }
};
