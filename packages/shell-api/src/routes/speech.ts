import { Hono } from "hono";
import type { AppEnv } from "../env";
import { getSpeechConfig } from "../speech/config";

export const speech = new Hono<AppEnv>();

speech.get("/config", c => c.json(getSpeechConfig(c.env)));
