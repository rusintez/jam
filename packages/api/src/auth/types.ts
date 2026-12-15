import type { Context } from "hono";
import type { Env, Variables } from "../env";

export type AuthContext = Context<{ Bindings: Env; Variables: Variables }>;
export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  picture: string | null;
};
export type ChallengeRow = {
  challenge: string;
  user_id: string | null;
  type: "registration" | "authentication";
};
export type PasskeyRow = {
  id: string;
  user_id: string;
  credential_id: string;
  public_key: string;
  counter: number;
  transports: string | null;
};

export const SESSION_COOKIE = "uikit_auth";
export const SESSION_DAYS = 30;
export const CHALLENGE_MINUTES = 5;
