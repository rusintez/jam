import { calendarTools } from "./services/calendar-tools";
import { docsTools } from "./services/docs";
import { driveTools } from "./services/drive-tools";
import { gmailTools } from "./services/gmail";
import { meetTools } from "./services/meet";
import { sheetsTools } from "./services/sheets-tools";
import { slidesTools } from "./services/slides";
import { statusTools } from "./services/status";
import type { IGoogleToolDefinition } from "./types";

export const googleTools: IGoogleToolDefinition[] = [
  ...statusTools,
  ...gmailTools,
  ...calendarTools,
  ...driveTools,
  ...docsTools,
  ...sheetsTools,
  ...slidesTools,
  ...meetTools,
];

export const googleToolNames = googleTools.map(tool => tool.name);
