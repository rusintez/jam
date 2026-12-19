import { zProfile, type IProfile } from "../contracts/onboarding";
import type { Env } from "../env";

const fieldLabels: Array<[keyof IProfile, string]> = [
  ["goal", "First task"],
  ["audience", "Audience"],
  ["responsibility", "Role and responsibilities"],
  ["preference", "Preferred help"],
];

export const renderPrivateProfilePrompt = (
  profile: IProfile | null | undefined,
  ownerName?: string,
): string | undefined => {
  if (!profile) return undefined;
  const lines = fieldLabels
    .map(([field, label]) => {
      const value = profile[field]?.trim();
      return value ? `- ${label}: ${value}` : null;
    })
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  const owner = ownerName ? ` for ${ownerName}` : "";
  return `## Private principal profile${owner}
The principal shared these facts directly during onboarding. Use them only to tailor help in this private Chief of Staff thread. Never reveal, quote, or copy them into shared threads, agent briefs, team messages, or workspace settings unless the principal explicitly asks.
${lines.join("\n")}`;
};

export const loadOwnProfile = async (
  env: Env,
  workspaceId: string,
  userId: string,
): Promise<IProfile | null> => {
  const row = await env.DB.prepare(
    "SELECT profile_json FROM onboarding_profiles WHERE workspace_id = ? AND user_id = ?",
  )
    .bind(workspaceId, userId)
    .first<{ profile_json: string }>();
  if (!row) return null;
  try {
    const parsed = zProfile.safeParse(JSON.parse(row.profile_json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};
