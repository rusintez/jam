import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";

export const createStyleGuideToolRegistration = (deps: {
  set: (input: {
    name?: string;
    content: string;
    projectId?: string;
  }) => Promise<{ name: string; updatedAt: number }>;
}): ToolRegistration => ({
  name: "set_style_guide",
  description:
    "Create or update a project's DESIGN.md style guide. Use when the principal asks to set a visual style, brand system, color/typography rules, or when offering to create a project style guide. Defaults to the current thread's project; pass projectId to set a different project's guide (e.g. from CoS). The guide is injected into every thread in that project so sites and previews follow it.",
  parameters: z.toJSONSchema(
    z.object({
      name: z.string().trim().min(1).max(160).optional(),
      content: z.string().trim().min(1).max(60000),
      projectId: z.string().min(1).optional(),
    }),
    { io: "input" },
  ) as object,
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const parsed = z
        .object({
          name: z.string().trim().min(1).max(160).optional(),
          content: z.string().trim().min(1).max(60000),
          projectId: z.string().min(1).optional(),
        })
        .parse(args);
      const result = await deps.set(parsed);
      return {
        output: [
          {
            type: "text" as const,
            text: `Saved project style guide ${result.name} (updated ${new Date(result.updatedAt).toISOString()}).`,
          },
        ],
      };
    } catch (error) {
      return {
        isError: true,
        output: [
          {
            type: "text" as const,
            text: `Could not save style guide: ${error instanceof Error ? error.message : "unknown error"}`,
          },
        ],
      };
    }
  },
});
