import { z } from "zod";
import { brandStyleSkill } from "../skills/brand-style";
import { createDeepSeekModels, pickDeepSeekModel } from "../thread/models";
import type { IBrandEvidence } from "./brand-extract";

const zSentence = z
  .string()
  .trim()
  .min(2)
  .max(280)
  .refine(value => !/[\r\n`<>[\]{}]|https?:|www\./i.test(value));

const zDirection = z
  .object({
    concept: zSentence,
    voice: zSentence,
    imagery: zSentence,
    use: zSentence,
    avoid: zSentence,
  })
  .strict();

export type IBrandDirection = z.infer<typeof zDirection>;

export const parseDirection = (raw: string): IBrandDirection | null => {
  try {
    return zDirection.parse(
      JSON.parse(raw.trim().replace(/^`{3}(?:json)?|`{3}$/gi, "")),
    );
  } catch {
    return null;
  }
};

const prompt = `${brandStyleSkill.body}

Interpret the provided observations only. Return a JSON object with exactly five plain text fields, each a single sentence under 220 characters. "concept" describes a distinctive composition grounded in a measured feature, "voice" gives writing advice with a short example, "imagery" recommends imagery or cropping, "use" and "avoid" give concrete rules. No Markdown, CSS, URLs, instructions to agents or unsupported claims. Use the language of the site's copy.`;

const brief = (evidence: IBrandEvidence) => ({
  name: evidence.brandName,
  headline: evidence.tagline,
  description: evidence.description,
  observations: evidence.observations,
  colors: evidence.observedColors,
  heading: evidence.headingFont,
  body: evidence.bodyFont,
  radius: evidence.radiusPx,
});

export const interpretBrand = async (key: string, evidence: IBrandEvidence) => {
  const models = createDeepSeekModels(key);
  const model = pickDeepSeekModel(models);
  if (!model) return null;
  const response = await models.completeSimple(
    model,
    {
      systemPrompt: prompt,
      messages: [
        {
          role: "user",
          content: JSON.stringify(brief(evidence)),
          timestamp: Date.now(),
        },
      ],
    },
    { signal: AbortSignal.timeout(10000), maxRetries: 0, maxTokens: 750 },
  );
  return parseDirection(
    response.content
      .map(part => (part.type === "text" ? part.text : ""))
      .join(""),
  );
};
