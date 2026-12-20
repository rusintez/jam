import { z } from "zod";
import { withGoogleToken } from "../http";
import { defineGoogleTool, type IGoogleToolDefinition } from "../types";
import {
  createAppCalendar,
  deleteAppCalendar,
  deleteCalendarEvent,
  getCalendarEvent,
  listAppCalendars,
  listCalendarEvents,
  resolveCalendarId,
  writeCalendarEvent,
} from "./calendar";

const readEventInput = z.object({
  calendarId: z.string().trim().min(1).optional(),
  eventId: z.string().trim().min(1),
});

const eventWriteFields = {
  calendarId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Defaults to the first app-created calendar."),
  summary: z.string().trim().min(1).max(300),
  description: z.string().max(10_000).optional(),
  location: z.string().max(500).optional(),
  start: z
    .string()
    .trim()
    .min(1)
    .describe("ISO date (YYYY-MM-DD) or date-time."),
  end: z.string().trim().min(1).describe("ISO date (YYYY-MM-DD) or date-time."),
  attendees: z
    .array(z.string().email())
    .max(100)
    .optional()
    .describe("Attendee emails; may send invitations."),
  createMeetLink: z
    .boolean()
    .optional()
    .describe("Add a Google Meet link via conferenceData."),
};

const createEventSchema = z.object(eventWriteFields);

const updateEventSchema = z.object({
  calendarId: z.string().trim().min(1).optional(),
  eventId: z.string().trim().min(1),
  summary: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(10_000).optional(),
  location: z.string().max(500).optional(),
  start: z.string().trim().min(1).optional(),
  end: z.string().trim().min(1).optional(),
  attendees: z.array(z.string().email()).max(100).optional(),
  createMeetLink: z.boolean().optional(),
});

const eventBody = (input: Record<string, unknown>) => {
  const body: Record<string, unknown> = {};
  for (const key of ["summary", "description", "location"]) {
    if (typeof input[key] === "string") body[key] = input[key];
  }
  if (typeof input.start === "string") {
    body.start = calendarTime(input.start);
  }
  if (typeof input.end === "string") body.end = calendarTime(input.end);
  if (Array.isArray(input.attendees)) {
    body.attendees = input.attendees
      .map(email => String(email).trim())
      .filter(Boolean)
      .map(email => ({ email }));
  }
  if (input.createMeetLink === true) {
    body.conferenceData = {
      createRequest: {
        requestId: crypto.randomUUID(),
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }
  return body;
};

const calendarTime = (value: string) => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return { date: trimmed };
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date/time "${value}"; use ISO 8601`);
  }
  return { dateTime: date.toISOString() };
};

export const calendarTools: IGoogleToolDefinition[] = [
  defineGoogleTool({
    name: "google_calendar_list",
    title: "List app calendars",
    description:
      "List secondary Google Calendars created by this app. Non-sensitive Calendar access cannot see the user's primary or existing calendars.",
    replay: "safe",
    service: "calendar",
    inputSchema: z.object({}),
    execute: ctx => listAppCalendars(ctx),
  }),
  defineGoogleTool({
    name: "google_calendar_create",
    title: "Create app calendar",
    description:
      "Create a secondary Google Calendar owned by this app. Events on it can include Google Meet links. The calendar id is tracked for later tools.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: z.object({
      summary: z.string().trim().min(1).max(250),
      description: z.string().max(4000).optional(),
      timeZone: z.string().trim().min(1).max(80).optional(),
    }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options => createAppCalendar(options, ctx, input)),
  }),
  defineGoogleTool({
    name: "google_calendar_delete",
    title: "Delete app calendar",
    description:
      "Delete an app-created secondary Google Calendar and all its events. Destructive.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: z.object({ calendarId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withGoogleToken(ctx, options =>
        deleteAppCalendar(options, ctx, input.calendarId),
      ),
  }),
  defineGoogleTool({
    name: "google_calendar_events_list",
    title: "List calendar events",
    description:
      "List upcoming events on an app-created calendar (default: first tracked app calendar) or on a public calendar id when the public events scope applies.",
    replay: "safe",
    service: "calendar",
    inputSchema: z.object({
      calendarId: z.string().trim().min(1).optional(),
      timeMin: z.string().trim().min(1).optional(),
      timeMax: z.string().trim().min(1).optional(),
      query: z.string().trim().min(1).optional(),
      maxResults: z.number().int().min(1).max(250).optional(),
    }),
    execute: async (ctx, input) => {
      const calendarId = await resolveCalendarId(ctx, input.calendarId);
      return withGoogleToken(ctx, options =>
        listCalendarEvents(options, calendarId, {
          timeMin: input.timeMin,
          timeMax: input.timeMax,
          q: input.query,
          maxResults: input.maxResults ?? 50,
        }),
      );
    },
  }),
  defineGoogleTool({
    name: "google_calendar_event_get",
    title: "Get calendar event",
    description:
      "Read one event from an app-created calendar (or a public calendar id) including its Meet link.",
    replay: "safe",
    service: "calendar",
    inputSchema: readEventInput,
    execute: async (ctx, input) => {
      const calendarId = await resolveCalendarId(ctx, input.calendarId);
      return withGoogleToken(ctx, options =>
        getCalendarEvent(options, calendarId, input.eventId),
      );
    },
  }),
  defineGoogleTool({
    name: "google_calendar_event_create",
    title: "Create calendar event",
    description:
      "Create an event on an app-created calendar. Set createMeetLink=true to add a Google Meet conference; optional attendees may receive invitations.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: createEventSchema,
    execute: async (ctx, input) => {
      const calendarId = await resolveCalendarId(ctx, input.calendarId);
      const body = eventBody(input);
      return withGoogleToken(ctx, options =>
        writeCalendarEvent(options, calendarId, null, body),
      );
    },
  }),
  defineGoogleTool({
    name: "google_calendar_event_update",
    title: "Update calendar event",
    description:
      "Patch fields on an event in an app-created calendar. Only provided fields change; createMeetLink=true adds a Meet conference.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: updateEventSchema,
    execute: async (ctx, input) => {
      const calendarId = await resolveCalendarId(ctx, input.calendarId);
      const body = eventBody(input);
      if (Object.keys(body).length === 0) {
        throw new Error("Provide at least one event field to update");
      }
      return withGoogleToken(ctx, options =>
        writeCalendarEvent(options, calendarId, input.eventId, body),
      );
    },
  }),
  defineGoogleTool({
    name: "google_calendar_event_delete",
    title: "Delete calendar event",
    description: "Delete an event from an app-created calendar. Destructive.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: readEventInput,
    execute: async (ctx, input) => {
      const calendarId = await resolveCalendarId(ctx, input.calendarId);
      return withGoogleToken(ctx, options =>
        deleteCalendarEvent(options, calendarId, input.eventId),
      );
    },
  }),
];
