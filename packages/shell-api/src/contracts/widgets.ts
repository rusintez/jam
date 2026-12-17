import { z } from "zod";

export const zWeatherCondition = z.enum([
  "sunny",
  "clear-night",
  "partly-cloudy",
  "cloudy",
  "rain",
  "storm",
  "snow",
  "fog",
  "windy",
]);
export type IWeatherCondition = z.infer<typeof zWeatherCondition>;

export const zWeatherWidget = z.object({
  kind: z.literal("weather"),
  location: z.string().trim().min(1).max(120),
  temperature: z.number().min(-120).max(160),
  unit: z.enum(["C", "F"]).default("C"),
  condition: zWeatherCondition,
  high: z.number().min(-120).max(160).optional(),
  low: z.number().min(-120).max(160).optional(),
  summary: z.string().trim().max(400).optional(),
});
export type IWeatherWidget = z.infer<typeof zWeatherWidget>;

export const zTeamMemberWidget = z.object({
  name: z.string().trim().min(1).max(120),
  role: z.string().trim().max(120).optional(),
  status: z.enum(["online", "away", "busy", "offline"]).default("offline"),
  picture: z.string().max(2000).nullable().optional(),
});
export type ITeamMemberWidget = z.infer<typeof zTeamMemberWidget>;

export const zTeamWidget = z.object({
  kind: z.literal("team"),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  members: z.array(zTeamMemberWidget).min(1).max(24),
});
export type ITeamWidget = z.infer<typeof zTeamWidget>;

export const zSiteWidgetItem = z.object({
  title: z.string().trim().min(1).max(120),
  url: z.string().url().max(2000),
  status: z.enum(["live", "stopped", "unknown"]).default("live"),
});
export type ISiteWidgetItem = z.infer<typeof zSiteWidgetItem>;

export const zSitesWidget = z.object({
  kind: z.literal("sites"),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  sites: z.array(zSiteWidgetItem).min(1).max(24),
});
export type ISitesWidget = z.infer<typeof zSitesWidget>;

export const zWidget = z.discriminatedUnion("kind", [
  zWeatherWidget,
  zTeamWidget,
  zSitesWidget,
]);
export type IWidget = z.infer<typeof zWidget>;

export const zShowWidgetArgs = z.object({
  kind: z.enum(["weather", "team", "sites"]),
  location: z.string().trim().min(1).max(120).optional(),
  temperature: z.number().min(-120).max(160).optional(),
  unit: z.enum(["C", "F"]).optional(),
  condition: zWeatherCondition.optional(),
  high: z.number().min(-120).max(160).optional(),
  low: z.number().min(-120).max(160).optional(),
  summary: z.string().trim().max(400).optional(),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  members: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        role: z.string().trim().max(120).optional(),
        status: z.enum(["online", "away", "busy", "offline"]).optional(),
        picture: z.string().max(2000).nullable().optional(),
      }),
    )
    .optional(),
  sites: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        url: z.string().url().max(2000),
        status: z.enum(["live", "stopped", "unknown"]).optional(),
      }),
    )
    .optional(),
});
export type IShowWidgetArgs = z.infer<typeof zShowWidgetArgs>;

const parseWeatherArgs = (args: z.infer<typeof zShowWidgetArgs>) => {
  if (!args.location || args.temperature === undefined || !args.condition) {
    return null;
  }
  const weather = zWeatherWidget.safeParse({
    kind: "weather",
    location: args.location,
    temperature: args.temperature,
    unit: args.unit ?? "C",
    condition: args.condition,
    high: args.high,
    low: args.low,
    summary: args.summary,
  });
  return weather.success ? weather.data : null;
};

const parseTeamArgs = (args: z.infer<typeof zShowWidgetArgs>) => {
  if (!args.members?.length) return null;
  const team = zTeamWidget.safeParse({
    kind: "team",
    title: args.title,
    subtitle: args.subtitle,
    members: args.members.map(member => ({
      ...member,
      status: member.status ?? "offline",
    })),
  });
  return team.success ? team.data : null;
};

const parseSitesArgs = (args: z.infer<typeof zShowWidgetArgs>) => {
  if (!args.sites?.length) return null;
  const sites = zSitesWidget.safeParse({
    kind: "sites",
    title: args.title,
    subtitle: args.subtitle,
    sites: args.sites.map(site => ({
      ...site,
      status: site.status ?? "live",
    })),
  });
  return sites.success ? sites.data : null;
};

export const parseWidgetArgs = (raw: unknown): IWidget | null => {
  const parsed = zShowWidgetArgs.safeParse(raw);
  if (!parsed.success) return null;
  const args = parsed.data;
  if (args.kind === "weather") return parseWeatherArgs(args);
  if (args.kind === "team") return parseTeamArgs(args);
  return parseSitesArgs(args);
};
