import type { IWeatherCondition, IWidget } from "@uikit/shell-api/contracts";
import { parseWidgetArgs } from "@uikit/shell-api/contracts";

const CONDITION_RULES: Array<[RegExp, IWeatherCondition]> = [
  [/thunder|storm|lightning/i, "storm"],
  [/snow|sleet|blizzard/i, "snow"],
  [/rain|shower|drizzle/i, "rain"],
  [/fog|mist|haze/i, "fog"],
  [/partly\s*(cloudy|sunny)/i, "partly-cloudy"],
  [/cloud|overcast/i, "cloudy"],
  [/clear\s*night|clear\s*sky.*night/i, "clear-night"],
  [/sunny|clear\s*sky|sunshine/i, "sunny"],
  [/wind|gust/i, "windy"],
];

const weatherWord =
  /\b(weather|forecast|temperature|humidity|feels\s+like|wind|rain|snow|sunny|cloudy)\b/i;

const conditionOf = (text: string): IWeatherCondition | null => {
  for (const [pattern, condition] of CONDITION_RULES) {
    if (pattern.test(text)) return condition;
  }
  return null;
};

const locationOf = (text: string) => {
  const match =
    /\b(?:in|for|at)\s+([A-Z][A-Za-zÀ-ÿ.'-]*(?:\s+[A-Z][A-Za-zÀ-ÿ.'-]*){0,3})/.exec(
      text,
    );
  if (!match) return "Current weather";
  const value = (match[1] ?? "").trim();
  return (
    value.split(/\s+(?:is|are|with|today|tomorrow|now)\b/i)[0]!.trim() ||
    "Current weather"
  );
};

const temperatureOf = (text: string) => {
  const match = /(-?\d+(?:\.\d+)?)\s*(?:°\s*([CF])?|degrees?\s*([CF])?)/i.exec(
    text,
  );
  if (!match) return null;
  const unit = (match[2] ?? match[3] ?? "").toUpperCase();
  return {
    temperature: Number(match[1]),
    unit: unit === "F" ? ("F" as const) : ("C" as const),
  };
};

export const detectWeatherWidget = (
  markdown: string | undefined,
): IWidget | null => {
  if (!markdown) return null;
  const text = markdown
    .replace(/[*_`#>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length > 1800 || !weatherWord.test(text)) return null;
  const condition = conditionOf(text);
  const temp = temperatureOf(text);
  if (!condition || !temp) return null;
  const widget = parseWidgetArgs({
    kind: "weather",
    location: locationOf(text),
    temperature: temp.temperature,
    unit: temp.unit,
    condition,
    summary: text.length > 160 ? `${text.slice(0, 157)}…` : text,
  });
  return widget;
};
