export type IInlinePart = {
  kind: "text" | "bold" | "code" | "link";
  text: string;
};

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s*]+)/g;

const linkParts = (part: string): IInlinePart[] => {
  let value = part;
  let trailing = /[.,;:!?]+$/.exec(value)?.[0] ?? "";
  value = value.slice(0, value.length - trailing.length);
  while (value.endsWith(")")) {
    const opens = value.split("(").length - 1;
    const closes = value.split(")").length - 1;
    if (closes <= opens) break;
    value = value.slice(0, -1);
    trailing = `)${trailing}`;
  }
  return [
    { kind: "link", text: value },
    ...(trailing ? [{ kind: "text" as const, text: trailing }] : []),
  ];
};

export function splitInline(text: string): IInlinePart[] {
  return text
    .split(INLINE)
    .filter(Boolean)
    .flatMap<IInlinePart>(part => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return [{ kind: "bold" as const, text: part.slice(2, -2) }];
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return [{ kind: "code" as const, text: part.slice(1, -1) }];
      }
      if (/^https?:\/\//.test(part)) return linkParts(part);
      return [{ kind: "text" as const, text: part }];
    });
}
