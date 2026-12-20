import { z } from "zod";
import {
  googleJson,
  googleUrl,
  withGoogleToken,
  type IGoogleApiOptions,
} from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";

const MEET_ORIGIN = "https://meet.googleapis.com";

type IMeetSpace = {
  name?: string;
  meetingUri?: string;
  meetingCode?: string;
  config?: Record<string, unknown>;
  activeConference?: { conferenceRecord?: string };
};

const meetSpaceName = (input: string) => {
  const trimmed = input.trim();
  if (trimmed.startsWith("spaces/")) return trimmed;
  const urlMatch = /meet\.google\.com\/([^/?#]+)/i.exec(trimmed);
  const code = urlMatch?.[1] ?? trimmed.replace(/^\/+|\/+$/g, "");
  if (!code) {
    throw new Error(
      "Provide a Meet meeting code, URL, or spaces/{id} resource name",
    );
  }
  return `spaces/${code}`;
};

const meetPath = (spaceName: string) => {
  const code = spaceName.slice("spaces/".length);
  return `/v2/spaces/${encodeURIComponent(code)}`;
};

const spaceView = (space: IMeetSpace) => ({
  name: space.name ?? "",
  meetingUri: space.meetingUri ?? null,
  meetingCode: space.meetingCode ?? null,
  config: space.config ?? {},
  activeConference: space.activeConference?.conferenceRecord ?? null,
});

export const getMeetSpace = async (
  options: IGoogleApiOptions,
  space: string,
) => {
  const name = meetSpaceName(space);
  const data = await googleJson<IMeetSpace>(
    options,
    "GET",
    googleUrl(MEET_ORIGIN, meetPath(name)),
  );
  return { space: spaceView(data ?? {}) };
};

const restriction = z
  .enum(["RESTRICTION_TYPE_UNSPECIFIED", "HOSTS_ONLY", "NO_RESTRICTION"])
  .optional();

const spaceConfigSchema = z.object({
  accessType: z.enum(["OPEN", "TRUSTED", "RESTRICTED"]).optional(),
  moderation: z.enum(["OFF", "ON"]).optional(),
  entryPointAccess: z.enum(["ALL", "CREATOR_APP_ONLY"]).optional(),
  attendanceReportGenerationType: z
    .enum(["GENERATE_REPORT", "DO_NOT_GENERATE"])
    .optional(),
  moderationRestrictions: z
    .object({
      chatRestriction: restriction,
      presentRestriction: restriction,
      reactionRestriction: restriction,
      defaultJoinAsViewerType: z.enum(["ON", "OFF"]).optional(),
    })
    .optional(),
  artifactConfig: z.record(z.string(), z.unknown()).optional(),
});

export const updateMeetSpace = async (
  options: IGoogleApiOptions,
  input: { space: string; config: z.infer<typeof spaceConfigSchema> },
) => {
  const name = meetSpaceName(input.space);
  const keys = Object.keys(input.config);
  if (keys.length === 0) {
    throw new Error("Provide at least one Meet space config field");
  }
  const updateMask = keys.map(key => `config.${key}`).join(",");
  const data = await googleJson<IMeetSpace>(
    options,
    "PATCH",
    googleUrl(MEET_ORIGIN, meetPath(name), { updateMask }),
    { name, config: input.config },
  );
  return { space: spaceView(data ?? {}) };
};

export const meetTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_meet_get_space",
    title: "Get Meet space settings",
    description:
      "Read a Google Meet space and its configuration using a meeting code, meet.google.com URL, or spaces/{id} name. Requires meetings.space.settings (non-sensitive).",
    replay: "safe",
    service: "meet",
    inputSchema: z.object({
      space: z
        .string()
        .trim()
        .min(1)
        .describe("Meeting code (abc-defg-hij), URL, or spaces/{id}."),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => getMeetSpace(options, input.space)),
  }),
  defineGoogleTool({
    name: "google_meet_update_space",
    title: "Update Meet space settings",
    description:
      "Patch moderation, access, entry-point, attendance-report, or artifact settings on a Google Meet space. Only provided config fields are updated; requires meetings.space.settings.",
    replay: "unsafe",
    service: "meet",
    inputSchema: z.object({
      space: z
        .string()
        .trim()
        .min(1)
        .describe("Meeting code (abc-defg-hij), URL, or spaces/{id}."),
      config: spaceConfigSchema,
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => updateMeetSpace(options, input)),
  }),
];
