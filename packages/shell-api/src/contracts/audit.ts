export type IAuditEvent = {
  id: string;
  kind: string;
  threadId: string | null;
  threadTitle: string | null;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  data: Record<string, unknown>;
  createdAt: number;
};

export type IAuditList = {
  events: IAuditEvent[];
  nextCursor: string | null;
};
