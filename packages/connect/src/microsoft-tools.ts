import { microsoftCalendarTools } from "./services/microsoft-calendar";
import { microsoftDriveTools } from "./services/microsoft-drive";
import { microsoftMailTools } from "./services/microsoft-mail";
import { microsoftStatusTools } from "./services/microsoft-status";
import type { IMicrosoftToolDefinition } from "./microsoft-types";

export const microsoftTools: IMicrosoftToolDefinition[] = [
  ...microsoftStatusTools,
  ...microsoftMailTools,
  ...microsoftCalendarTools,
  ...microsoftDriveTools,
];

export const microsoftToolNames = microsoftTools.map(tool => tool.name);
