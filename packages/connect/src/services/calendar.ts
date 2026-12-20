import { googleJson, googleUrl, type IGoogleApiOptions } from "../http";
import type { IGoogleCalendarRecord, IGoogleToolContext } from "../types";
import { orDefault } from "../values";

const CALENDAR_ORIGIN = "https://www.googleapis.com";
const calendarPath = (calendarId: string, suffix = "") =>
  `/calendar/v3/calendars/${encodeURIComponent(calendarId)}${suffix}`;

type ICalendarResponse = {
  id?: string;
  summary?: string;
  description?: string;
  timeZone?: string;
};

type IEventDateTime = { date?: string; dateTime?: string; timeZone?: string };

type ICalendarEvent = {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  htmlLink?: string;
  start?: IEventDateTime;
  end?: IEventDateTime;
  attendees?: Array<{ email?: string; responseStatus?: string }>;
  conferenceData?: {
    entryPoints?: Array<{
      entryPointType?: string;
      uri?: string;
      label?: string;
    }>;
  };
};

const eventView = (event: ICalendarEvent) => {
  const conference = orDefault(event.conferenceData, {});
  const entries = orDefault(conference.entryPoints, []);
  const video = entries.find(entry => entry.entryPointType === "video");
  const link = orDefault(video, entries[0]);
  return {
    id: orDefault(event.id, ""),
    summary: orDefault(event.summary, ""),
    description: orDefault(event.description, null),
    location: orDefault(event.location, null),
    status: orDefault(event.status, null),
    htmlLink: orDefault(event.htmlLink, null),
    start: orDefault(event.start, null),
    end: orDefault(event.end, null),
    attendees: orDefault(event.attendees, []),
    meetLink: orDefault(link?.uri, null),
  };
};

export const resolveCalendarId = async (
  ctx: IGoogleToolContext,
  requested?: string,
) => {
  if (requested?.trim()) return requested.trim();
  const calendars = await ctx.calendarStore.list(ctx.accountId);
  const first = calendars[0];
  if (!first) {
    throw new Error(
      "No app-created calendar yet. Call google_calendar_create first or pass a calendarId (public calendars are also readable).",
    );
  }
  return first.calendarId;
};

export const createAppCalendar = async (
  options: IGoogleApiOptions,
  ctx: IGoogleToolContext,
  input: { summary: string; description?: string; timeZone?: string },
) => {
  const data = await googleJson<ICalendarResponse>(
    options,
    "POST",
    googleUrl(CALENDAR_ORIGIN, "/calendar/v3/calendars"),
    {
      summary: input.summary,
      ...(input.description ? { description: input.description } : {}),
      ...(input.timeZone ? { timeZone: input.timeZone } : {}),
    },
  );
  if (!data?.id)
    throw new Error("Google Calendar did not return a calendar id");
  const record: IGoogleCalendarRecord = {
    calendarId: data.id,
    summary: data.summary ?? input.summary,
    timeZone: data.timeZone ?? input.timeZone ?? null,
    createdAt: Date.now(),
  };
  await ctx.calendarStore.remember(ctx.accountId, record);
  return { calendar: record };
};

export const listAppCalendars = async (ctx: IGoogleToolContext) => ({
  calendars: await ctx.calendarStore.list(ctx.accountId),
  note: "Only calendars created by this app are tracked; other calendars require sensitive Calendar scopes.",
});

export const deleteAppCalendar = async (
  options: IGoogleApiOptions,
  ctx: IGoogleToolContext,
  calendarId: string,
) => {
  await googleJson<void>(
    options,
    "DELETE",
    googleUrl(CALENDAR_ORIGIN, calendarPath(calendarId)),
  );
  await ctx.calendarStore.forget(ctx.accountId, calendarId);
  return { deleted: true, calendarId };
};

export const listCalendarEvents = async (
  options: IGoogleApiOptions,
  calendarId: string,
  query: Record<string, string | number | boolean | undefined>,
) => {
  const data = await googleJson<{
    items?: ICalendarEvent[];
    nextPageToken?: string;
  }>(
    options,
    "GET",
    googleUrl(CALENDAR_ORIGIN, calendarPath(calendarId, "/events"), {
      ...query,
      singleEvents: true,
      orderBy: "startTime",
    }),
  );
  return {
    calendarId,
    events: (data?.items ?? []).map(eventView),
    nextPageToken: data?.nextPageToken ?? null,
  };
};

export const getCalendarEvent = async (
  options: IGoogleApiOptions,
  calendarId: string,
  eventId: string,
) => {
  const event = await googleJson<ICalendarEvent>(
    options,
    "GET",
    googleUrl(
      CALENDAR_ORIGIN,
      calendarPath(calendarId, `/events/${encodeURIComponent(eventId)}`),
    ),
  );
  return { calendarId, event: eventView(event ?? {}) };
};

const eventWriteUrl = (calendarId: string, suffix = "") =>
  googleUrl(CALENDAR_ORIGIN, calendarPath(calendarId, `/events${suffix}`), {
    conferenceDataVersion: 1,
  });

export const writeCalendarEvent = async (
  options: IGoogleApiOptions,
  calendarId: string,
  eventId: string | null,
  body: Record<string, unknown>,
) => {
  const method = eventId ? "PATCH" : "POST";
  const suffix = eventId ? `/${encodeURIComponent(eventId)}` : "";
  const event = await googleJson<ICalendarEvent>(
    options,
    method,
    eventWriteUrl(calendarId, suffix),
    body,
  );
  return { calendarId, event: eventView(event ?? {}) };
};

export const deleteCalendarEvent = async (
  options: IGoogleApiOptions,
  calendarId: string,
  eventId: string,
) => {
  await googleJson<void>(
    options,
    "DELETE",
    googleUrl(
      CALENDAR_ORIGIN,
      calendarPath(calendarId, `/events/${encodeURIComponent(eventId)}`),
    ),
  );
  return { deleted: true, calendarId, eventId };
};
