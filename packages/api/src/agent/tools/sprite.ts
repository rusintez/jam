import type { Env } from "../../env";
import { spriteExec } from "../../sprites";
import type { IToolResult } from "./result";

type SkillTarget = {
  name: string;
  reference: string;
  root: string;
  target: string;
};

export const skillTarget = (args: unknown): SkillTarget | null => {
  const input = args as { name?: string; reference?: string };
  const name = input.name === "brand" ? "brand" : "fly";
  const reference = input.reference ?? "";
  if (reference && !/^[a-z0-9_-]+\.md$/.test(reference)) return null;
  const root = `/home/sprite/.pi/agent/skills/${name}`;
  return {
    name,
    reference,
    root,
    target: reference ? `${root}/references/${reference}` : `${root}/SKILL.md`,
  };
};

export const skillCommand = (target: {
  name: string;
  root: string;
  file: string;
}) => `set -e
if [ ! -f ${target.root}/SKILL.md ]; then
  rm -rf /tmp/superfly-skills
  git clone --depth 1 https://github.com/superfly/skills /tmp/superfly-skills
  mkdir -p /home/sprite/.pi/agent/skills
  rm -rf ${target.root} /home/sprite/.pi/agent/skills/brand
  cp -r /tmp/superfly-skills/plugins/fly/skills/${target.name} ${target.root}
  cp -r /tmp/superfly-skills/plugins/fly/skills/brand /home/sprite/.pi/agent/skills/brand
fi
cat ${target.file}`;

export const spriteSkillResult = async (
  env: Env,
  docId: string | null,
  args: unknown,
): Promise<IToolResult> => {
  if (!env.SPRITE_TOKEN || !docId) {
    return {
      output: [
        {
          type: "text",
          text: "A Sprites sandbox is not configured.",
        },
      ],
      isError: true,
    };
  }
  const target = skillTarget(args);
  if (!target) {
    return {
      output: [{ type: "text", text: "Invalid reference name." }],
      isError: true,
    };
  }
  const result = await spriteExec(
    env,
    docId,
    skillCommand({ ...target, file: target.target }),
    "/home/sprite",
  );
  if (result.exitCode !== 0) {
    return {
      output: [
        {
          type: "text",
          text: `Could not load Sprite skill: ${result.stderr.slice(0, 1_000)}`,
        },
      ],
      isError: true,
    };
  }
  return {
    output: [
      {
        type: "text",
        text: `Sprite skill ${target.name}${target.reference ? `/${target.reference}` : ""}:\n\n${result.stdout}`,
      },
    ],
  };
};
