import type { Env } from "../../env";
import { spriteExec } from "../../sprites";
import type { IToolResult } from "./result";

const runShell = async (
  env: Env,
  docId: string,
  command: string,
  cwd?: string,
) => {
  if (env.SPRITE_TOKEN) {
    return spriteExec(env, docId, command, cwd);
  }
  return {
    exitCode: 1,
    stdout: "",
    stderr: "SPRITE_TOKEN is not configured.",
  };
};

export const shellResult = async (
  env: Env,
  docId: string | null,
  canEdit: boolean,
  args: unknown,
): Promise<IToolResult> => {
  if (!canEdit) {
    return {
      output: [
        {
          type: "text",
          text: "Only board editors can run shell commands.",
        },
      ],
    };
  }
  const input = args as { command?: string; cwd?: string };
  const command = input.command?.trim();
  if (!command) {
    return {
      output: [{ type: "text", text: "Command is required." }],
    };
  }
  if (!docId) {
    return {
      output: [{ type: "text", text: "Board id is missing." }],
    };
  }
  const result = await runShell(env, docId, command, input.cwd);
  return {
    output: [
      {
        type: "text",
        text: JSON.stringify(
          result ?? { exitCode: 1, stdout: "", stderr: "Command failed" },
        ),
      },
    ],
  };
};
