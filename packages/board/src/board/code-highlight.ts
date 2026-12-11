import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-json";
import "prismjs/components/prism-python";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-sql";
import type { CodeLanguage } from "./code";

export function highlight(code: string, language: CodeLanguage) {
  const grammar = Prism.languages[language];
  if (!grammar) return null;
  try {
    return Prism.highlight(code, grammar, language);
  } catch {
    return null;
  }
}
