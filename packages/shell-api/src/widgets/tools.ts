import { z } from "zod";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import { parseWidgetArgs, zShowWidgetArgs } from "../contracts";

export const createWidgetToolRegistration = (): ToolRegistration => ({
  name: "show_widget",
  description:
    "Render a visual, icon-first response card for the user. Use this whenever the reply is about weather/forecast conditions (kind=weather: location, temperature, unit C/F, condition, optional high/low/summary), team/teammates (kind=team: title/subtitle, members [{name, role, status online|away|busy|offline, picture?}]), or exposed live sites (kind=sites: title/subtitle, sites [{title, url, status live|stopped|unknown}]). Call it in addition to a short text answer so users who scan visually or cannot read long text still understand the key facts. Use real data from tools/web_search; never invent temperatures, people, or URLs.",
  parameters: z.toJSONSchema(zShowWidgetArgs, { io: "input" }) as object,
  replay: "safe",
  execute: async (args: Record<string, unknown>) => {
    const widget = parseWidgetArgs(args);
    if (!widget) {
      return {
        isError: true,
        output: [
          {
            type: "text" as const,
            text: "Invalid widget data. For weather provide location, temperature, condition; for team provide members; for sites provide sites with title and url.",
          },
        ],
      };
    }
    const summary =
      widget.kind === "weather"
        ? `weather in ${widget.location} (${widget.temperature}°${widget.unit})`
        : widget.kind === "team"
          ? `team widget with ${widget.members.length} members`
          : `sites widget with ${widget.sites.length} sites`;
    return {
      output: [
        {
          type: "text" as const,
          text: `Displayed ${summary} for the user. Keep any accompanying text brief.`,
        },
      ],
    };
  },
});
