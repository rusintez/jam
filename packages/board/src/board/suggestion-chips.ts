type SuggestionMessage = {
  id: string;
  role: "user" | "assistant";
  suggestions?: string[];
};

type SuggestionEvent = {
  kind: string;
  data: unknown;
};

const eventData = (event: SuggestionEvent) =>
  event.data && typeof event.data === "object"
    ? (event.data as { suggestions?: unknown; messageId?: string })
    : {};

const eventChips = (event: SuggestionEvent) => {
  const { suggestions } = eventData(event);
  return Array.isArray(suggestions)
    ? suggestions.filter((item): item is string => typeof item === "string")
    : [];
};

const messageChips = (message: SuggestionMessage) =>
  Array.isArray(message.suggestions)
    ? message.suggestions.filter(
        (item): item is string => typeof item === "string",
      )
    : [];

export function latestSuggestionChips(
  messages: SuggestionMessage[],
  events: SuggestionEvent[],
) {
  const latest = [...messages]
    .toReversed()
    .find(message => message.role === "assistant");
  if (!latest) return [];
  const update = [...events]
    .toReversed()
    .find(
      event =>
        event.kind === "suggestions" &&
        eventData(event).messageId === latest.id,
    );
  const chips = update ? eventChips(update) : [];
  return chips.length ? chips : messageChips(latest);
}
