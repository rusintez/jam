export type DocSummary = {
  id: string;
  title: string;
  role: "owner" | "editor" | "viewer";
  createdAt: number;
  updatedAt: number;
  thumbnailRev?: number;
};

export type DocsUser = {
  id: string;
  email: string;
  name?: string | null;
  picture?: string | null;
};

export type Session = { user: DocsUser | null };
export type Theme = "light" | "dark";
