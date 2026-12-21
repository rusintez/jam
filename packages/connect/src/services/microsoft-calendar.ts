import { z } from "zod";
import {
  microsoftGraphUrl,
  microsoftJson,
  withMicrosoftToken,
  type IMicrosoftApiOptions,
} from "../microsoft-http";
import {
  defineMicrosoftTool,
  type IMicrosoftToolDefinition,
} from "../microsoft-types";
import { orDefault } from "../values";

const EVENT_SELECT =
  "id,subject,bodyPreview,body,start,end,location,attendees,organizer,isOnlineMeeting,onlineMeeting,webLink,status,isAllDay,recurrence";

type IGraphDateTime = { dateTime?: string; timeZone?: string };

type IGraphAttendee = {
  emailAddress?: { address?: string; name?: string };
  type?: string;
  status?: { response?: string; time?: string };
};

type IGraphEvent = {
  id?: string;
  subject?: string;
  bodyPreview?: string;
  body?: { contentType?: string; content?: string };
  start?: IGraphDateTime;
  end?: IGraphDateTime;
  location?: { displayName?: string };
  attendees?: IGraphAttendee[];
  organizer?: { emailAddress?: { address?: string; name?: string } };
  isOnlineMeeting?: boolean;
  onlineMeeting?: { joinUrl?: string } | null;
  webLink?: string;
  status?: { response?: string } | string;
  isAllDay?: boolean;
  recurrence?: unknown;
};

type IGraphCalendar = {
  id?: string;
  name?: string;
  color?: string;
  isDefault?: boolean;
  canEdit?: boolean;
  canShare?: boolean;
  isVisible?: boolean;
  owner?: { name?: string; address?: string };
};

const dateTimeSchema = z.object({
  dateTime: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .describe("ISO 8601 date or date-time, e.g. 2026-12-22T10:00:00."),
  timeZone: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .optional()
    .describe("IANA/Windows time zone name; defaults to UTC."),
});

type IEventTimeInput = z.infer<typeof dateTimeSchema>;

const normalizeEventTime = (value: IEventTimeInput) => {
  let dateTime = value.dateTime.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateTime)) dateTime = `${dateTime}T00:00:00`;
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateTime);
  const parsed = new Date(hasZone ? dateTime : `${dateTime}Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date/time "${value.dateTime}"; use ISO 8601`);
  }
  if (hasZone) {
    return { dateTime: parsed.toISOString().slice(0, 19), timeZone: "UTC" };
  }
  return { dateTime, timeZone: value.timeZone?.trim() || "UTC" };
};

const isoRangeBound = (value: string | undefined, fallback: Date) => {
  const date = value ? new Date(value) : fallback;
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid date/time "${value}"; use ISO 8601`);
  }
  return date.toISOString();
};

const calendarView = (calendar: IGraphCalendar) => ({
  id: orDefault(calendar.id, ""),
  name: orDefault(calendar.name, ""),
  color: orDefault(calendar.color, null),
  isDefault: orDefault(calendar.isDefault, false),
  canEdit: orDefault(calendar.canEdit, false),
  canShare: orDefault(calendar.canShare, false),
  isVisible: orDefault(calendar.isVisible, false),
  owner: calendar.owner ?? null,
});

const attendeeView = (attendee: IGraphAttendee) => ({
  email: orDefault(attendee.emailAddress?.address, null),
  name: orDefault(attendee.emailAddress?.name, null),
  type: orDefault(attendee.type, null),
  response: orDefault(attendee.status?.response, null),
});

const eventView = (event: IGraphEvent) => ({
  id: orDefault(event.id, ""),
  subject: orDefault(event.subject, ""),
  bodyPreview: orDefault(event.bodyPreview, ""),
  body: {
    contentType: orDefault(event.body?.contentType, "text"),
    content: orDefault(event.body?.content, ""),
  },
  start: orDefault(event.start, null),
  end: orDefault(event.end, null),
  location: orDefault(event.location?.displayName, null),
  attendees: (event.attendees ?? []).map(attendeeView),
  organizer: event.organizer ?? null,
  isOnlineMeeting: orDefault(event.isOnlineMeeting, false),
  onlineMeetingUrl: orDefault(event.onlineMeeting?.joinUrl, null),
  webLink: orDefault(event.webLink, null),
  status: orDefault(event.status, null),
  isAllDay: orDefault(event.isAllDay, false),
  recurrence: orDefault(event.recurrence, null),
});

const teamsFields = (createTeamsLink?: boolean) => {
  if (createTeamsLink === undefined) return {};
  if (!createTeamsLink) return { isOnlineMeeting: false };
  return {
    isOnlineMeeting: true,
    onlineMeetingProvider: "teamsForBusiness",
  };
};

const attendeeFields = (attendees: string[]) =>
  attendees.map(email => ({
    emailAddress: { address: email },
    type: "required",
  }));

const eventFields = (input: {
  subject?: string;
  description?: string;
  location?: string;
  start?: IEventTimeInput;
  end?: IEventTimeInput;
  attendees?: string[];
  createTeamsLink?: boolean;
}) => {
  const fields: Record<string, unknown> = {
    ...teamsFields(input.createTeamsLink),
  };
  if (input.subject !== undefined) fields.subject = input.subject;
  if (input.description !== undefined) {
    fields.body = { contentType: "Text", content: input.description };
  }
  if (input.location !== undefined) {
    fields.location = { displayName: input.location };
  }
  if (input.start !== undefined) fields.start = normalizeEventTime(input.start);
  if (input.end !== undefined) fields.end = normalizeEventTime(input.end);
  if (input.attendees !== undefined) {
    fields.attendees = attendeeFields(input.attendees);
  }
  return fields;
};

export const listMicrosoftCalendars = async (options: IMicrosoftApiOptions) => {
  const data = await microsoftJson<{ value?: IGraphCalendar[] }>(
    options,
    "GET",
    microsoftGraphUrl("/me/calendars", {
      $select: "id,name,color,isDefault,canEdit,canShare,isVisible,owner",
    }),
  );
  return { calendars: (data?.value ?? []).map(calendarView) };
};

export const listMicrosoftCalendarEvents = async (
  options: IMicrosoftApiOptions,
  input: {
    calendarId?: string;
    startDateTime?: string;
    endDateTime?: string;
    top?: number;
  },
) => {
  const now = new Date();
  const startDateTime = isoRangeBound(input.startDateTime, now);
  const endDateTime = isoRangeBound(
    input.endDateTime,
    new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
  );
  const path = input.calendarId
    ? `/me/calendars/${encodeURIComponent(input.calendarId)}/calendarView`
    : "/me/calendarView";
  const data = await microsoftJson<{ value?: IGraphEvent[] }>(
    options,
    "GET",
    microsoftGraphUrl(path, {
      startDateTime,
      endDateTime,
      $select: EVENT_SELECT,
      $top: input.top ?? 50,
      $orderby: "start/dateTime asc",
    }),
  );
  return {
    calendarId: input.calendarId ?? null,
    startDateTime,
    endDateTime,
    events: (data?.value ?? []).map(eventView),
  };
};

export const getMicrosoftCalendarEvent = async (
  options: IMicrosoftApiOptions,
  eventId: string,
) => {
  const event = await microsoftJson<IGraphEvent>(
    options,
    "GET",
    microsoftGraphUrl(`/me/events/${encodeURIComponent(eventId)}`, {
      $select: EVENT_SELECT,
    }),
  );
  return { event: eventView(event ?? {}) };
};

export const createMicrosoftCalendarEvent = async (
  options: IMicrosoftApiOptions,
  input: {
    calendarId?: string;
    subject: string;
    description?: string;
    location?: string;
    start: IEventTimeInput;
    end: IEventTimeInput;
    attendees?: string[];
    createTeamsLink?: boolean;
  },
) => {
  const path = input.calendarId
    ? `/me/calendars/${encodeURIComponent(input.calendarId)}/events`
    : "/me/events";
  const event = await microsoftJson<IGraphEvent>(
    options,
    "POST",
    path,
    eventFields(input),
  );
  return {
    calendarId: input.calendarId ?? null,
    event: eventView(event ?? {}),
  };
};

export const updateMicrosoftCalendarEvent = async (
  options: IMicrosoftApiOptions,
  eventId: string,
  input: {
    subject?: string;
    description?: string;
    location?: string;
    start?: IEventTimeInput;
    end?: IEventTimeInput;
    attendees?: string[];
    createTeamsLink?: boolean;
  },
) => {
  const fields = eventFields(input);
  if (Object.keys(fields).length === 0) {
    throw new Error("Provide at least one event field to update");
  }
  const event = await microsoftJson<IGraphEvent>(
    options,
    "PATCH",
    `/me/events/${encodeURIComponent(eventId)}`,
    fields,
  );
  return { event: eventView(event ?? {}) };
};

export const deleteMicrosoftCalendarEvent = async (
  options: IMicrosoftApiOptions,
  eventId: string,
) => {
  await microsoftJson<void>(
    options,
    "DELETE",
    `/me/events/${encodeURIComponent(eventId)}`,
  );
  return { deleted: true, eventId };
};

const attendeesSchema = z.array(z.string().email()).max(100).optional();

export const microsoftCalendarTools: IMicrosoftToolDefinition[] = [
  defineMicrosoftTool({
    name: "microsoft_calendar_list",
    title: "List Outlook calendars",
    description:
      "List the connected Microsoft account's calendars, including the default calendar and visibility/edit permissions.",
    replay: "safe",
    service: "calendar",
    inputSchema: z.object({}),
    execute: ctx =>
      withMicrosoftToken(ctx, options => listMicrosoftCalendars(options)),
  }),
  defineMicrosoftTool({
    name: "microsoft_calendar_events_list",
    title: "List Outlook calendar events",
    description:
      "List events from the connected user's default calendar or a specific calendar id within a time range (defaults: now to seven days ahead).",
    replay: "safe",
    service: "calendar",
    inputSchema: z.object({
      calendarId: z.string().trim().min(1).optional(),
      startDateTime: z.string().trim().min(1).optional(),
      endDateTime: z.string().trim().min(1).optional(),
      top: z.number().int().min(1).max(100).optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        listMicrosoftCalendarEvents(options, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_calendar_event_get",
    title: "Get Outlook calendar event",
    description:
      "Read one calendar event by id, including attendees, body, and online meeting link.",
    replay: "safe",
    service: "calendar",
    inputSchema: z.object({ eventId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        getMicrosoftCalendarEvent(options, input.eventId),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_calendar_event_create",
    title: "Create Outlook calendar event",
    description:
      "Create an event on the connected user's default calendar or a specific calendar id. Set createTeamsLink=true for a Microsoft Teams online meeting; attendees may receive invitations.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: z.object({
      calendarId: z.string().trim().min(1).optional(),
      subject: z.string().trim().min(1).max(300),
      description: z.string().max(10_000).optional(),
      location: z.string().max(500).optional(),
      start: dateTimeSchema,
      end: dateTimeSchema,
      attendees: attendeesSchema,
      createTeamsLink: z.boolean().optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        createMicrosoftCalendarEvent(options, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_calendar_event_update",
    title: "Update Outlook calendar event",
    description:
      "Update fields on an existing calendar event. Only provided fields change; createTeamsLink=true adds a Microsoft Teams link.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: z.object({
      eventId: z.string().trim().min(1),
      subject: z.string().trim().min(1).max(300).optional(),
      description: z.string().max(10_000).optional(),
      location: z.string().max(500).optional(),
      start: dateTimeSchema.optional(),
      end: dateTimeSchema.optional(),
      attendees: attendeesSchema,
      createTeamsLink: z.boolean().optional(),
    }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        updateMicrosoftCalendarEvent(options, input.eventId, input),
      ),
  }),
  defineMicrosoftTool({
    name: "microsoft_calendar_event_delete",
    title: "Delete Outlook calendar event",
    description: "Delete a calendar event. Destructive.",
    replay: "unsafe",
    service: "calendar",
    inputSchema: z.object({ eventId: z.string().trim().min(1) }),
    execute: (ctx, input) =>
      withMicrosoftToken(ctx, options =>
        deleteMicrosoftCalendarEvent(options, input.eventId),
      ),
  }),
];
