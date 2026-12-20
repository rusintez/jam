import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import type { ISite } from "../contracts";

export type ISiteToolDeps = {
  expose: (args: {
    port: number;
    slug?: string;
    title?: string;
    sandbox?: string;
  }) => Promise<ISite>;
  list: () => Promise<ISite[]>;
  remove: (identifier: string) => Promise<{ slug: string; title: string }>;
};

const schemaOf = (shape: z.ZodRawShape) =>
  z.toJSONSchema(z.object(shape), { io: "input" }) as object;

const errorResult = (prefix: string, error: unknown) => ({
  isError: true,
  output: [
    {
      type: "text" as const,
      text: `${prefix}: ${error instanceof Error ? error.message : "unknown error"}`,
    },
  ],
});

const exposeSchema = z.object({
  port: z.number().int().min(1024).max(65535),
  slug: z.string().trim().min(1).max(63).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  sandbox: z.string().trim().min(1).optional(),
});

const exposeTool = (deps: ISiteToolDeps): ToolRegistration => ({
  name: "expose_port",
  description:
    "Expose an HTTP/WebSocket server running on a port in this thread's sandbox at a public URL like https://<slug>.breezy.zsx.app. Start the server first (bind 0.0.0.0 or 127.0.0.1) and verify it with curl. Each port gets its own subdomain; call again for additional ports. Principal only. Returns the public URL.",
  parameters: schemaOf({
    port: exposeSchema.shape.port,
    slug: exposeSchema.shape.slug,
    title: exposeSchema.shape.title,
    sandbox: exposeSchema.shape.sandbox,
  }),
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const parsed = exposeSchema.parse(args);
      const site = await deps.expose(parsed);
      return {
        output: [
          {
            type: "text" as const,
            text: `Exposed "${site.title}" on port ${site.port}. Public URL: ${site.url} (siteId ${site.id}, slug ${site.slug}).`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not expose port", error);
    }
  },
});

const listTool = (deps: ISiteToolDeps): ToolRegistration => ({
  name: "list_sites",
  description:
    "List sites exposed from sandboxes in this thread with their ports, slugs, and public URLs.",
  parameters: schemaOf({}),
  replay: "safe",
  execute: async () => {
    try {
      const sites = await deps.list();
      const lines = sites.map(
        site =>
          `- ${site.title}: ${site.url} (port ${site.port}, slug ${site.slug}, id ${site.id})`,
      );
      return {
        output: [
          {
            type: "text" as const,
            text: lines.join("\n") || "No sites exposed in this thread.",
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not list sites", error);
    }
  },
});

const removeTool = (deps: ISiteToolDeps): ToolRegistration => ({
  name: "archive_site",
  description:
    "Archive a public site exposure by slug or site id. Stops serving the URL; does not stop the server process in the sandbox.",
  parameters: schemaOf({ identifier: z.string().trim().min(1) }),
  replay: "unsafe",
  execute: async (args: Record<string, unknown>) => {
    try {
      const identifier = z.string().trim().min(1).parse(args.identifier);
      const removed = await deps.remove(identifier);
      return {
        output: [
          {
            type: "text" as const,
            text: `Archived site "${removed.title}" (${removed.slug}).`,
          },
        ],
      };
    } catch (error) {
      return errorResult("Could not remove site", error);
    }
  },
});

export const createSiteToolRegistrations = (
  deps: ISiteToolDeps,
): ToolRegistration[] => [exposeTool(deps), listTool(deps), removeTool(deps)];
