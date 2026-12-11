const asList = (value: unknown): unknown[] | null => {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;
  const suggestions = (value as { suggestions?: unknown }).suggestions;
  return Array.isArray(suggestions) ? suggestions : null;
};

const normalize = (list: unknown[]) =>
  [
    ...new Set(
      list
        .filter((item): item is string => typeof item === "string")
        .map(item => item.trim().slice(0, 80))
        .filter(Boolean),
    ),
  ].slice(0, 3);

export const parseSuggestionList = (text: string) => {
  const source = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "");
  const candidates = [
    source,
    /\[[\s\S]*\]/.exec(source)?.[0],
    /\{[\s\S]*\}/.exec(source)?.[0],
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      const list = asList(JSON.parse(candidate) as unknown);
      if (list) {
        const suggestions = normalize(list);
        if (suggestions.length) return suggestions;
      }
    } catch {
      // Try the next candidate.
    }
  }
  return [];
};

const OBJECT_ACTIONS = new Set([
  "add_sticky",
  "add_shape",
  "add_text",
  "add_code_block",
  "add_image",
]);

export const addsBoardObjects = (actions: { type: string }[]) =>
  actions.some(action => OBJECT_ACTIONS.has(action.type));

export const fallbackSuggestionList = (
  selected: boolean,
  hasObjects: boolean,
) => {
  if (selected) {
    return [
      "Explain the selected object",
      "Suggest a cleaner layout",
      "What is missing here?",
    ];
  }
  if (hasObjects) {
    return [
      "Summarize this board",
      "Find gaps in this plan",
      "Turn this into a checklist",
    ];
  }
  return [
    "Sketch a 3-step flow",
    "Brainstorm ideas for this board",
    "Create a simple plan",
  ];
};
