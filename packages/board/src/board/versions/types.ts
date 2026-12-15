export type Version = {
  id: string;
  createdAt: number;
  label: string | null;
  size: number;
  author: { name?: string | null; email: string } | null;
};
