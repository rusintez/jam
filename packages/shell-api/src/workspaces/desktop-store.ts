import type { Env } from "../env";

export type IDesktopStatus = "missing" | "provisioning" | "ready" | "error";

export type IDesktopRow = {
  sandbox_id: string;
  workspace_id: string;
  kasm_user: string;
  kasm_password: string;
  status: IDesktopStatus;
  error: string | null;
  updated_at: number;
};

export const getDesktopRow = async (env: Env, sandboxId: string) =>
  env.DB.prepare("SELECT * FROM sandbox_desktops WHERE sandbox_id = ?")
    .bind(sandboxId)
    .first<IDesktopRow>();

export const createDesktopRow = async (
  env: Env,
  workspaceId: string,
  sandboxId: string,
): Promise<IDesktopRow> => {
  const now = Date.now();
  const passwordBytes = crypto.getRandomValues(new Uint8Array(24));
  const kasmPassword = Array.from(passwordBytes, byte =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const row: IDesktopRow = {
    sandbox_id: sandboxId,
    workspace_id: workspaceId,
    kasm_user: "shell",
    kasm_password: kasmPassword,
    status: "missing",
    error: null,
    updated_at: now,
  };
  await env.DB.prepare(
    `INSERT INTO sandbox_desktops
      (sandbox_id, workspace_id, kasm_user, kasm_password, status, error, updated_at)
     VALUES (?, ?, ?, ?, 'missing', NULL, ?)`,
  )
    .bind(sandboxId, workspaceId, row.kasm_user, kasmPassword, now)
    .run();
  return row;
};

export const updateDesktopStatus = async (
  env: Env,
  sandboxId: string,
  status: IDesktopStatus,
  error: string | null = null,
) => {
  await env.DB.prepare(
    "UPDATE sandbox_desktops SET status = ?, error = ?, updated_at = ? WHERE sandbox_id = ?",
  )
    .bind(status, error, Date.now(), sandboxId)
    .run();
};

export const deleteDesktopRow = async (env: Env, sandboxId: string) => {
  await env.DB.prepare("DELETE FROM sandbox_desktops WHERE sandbox_id = ?")
    .bind(sandboxId)
    .run();
};
