export type SessionUser = { id: string; email: string };
export type Session = { user: SessionUser | null; hasPasskey: boolean };
export type Providers = { google: boolean };
export type PasskeyInfo = {
  id: string;
  createdAt: number;
  lastUsedAt: number | null;
};
