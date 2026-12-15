import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

export class WorkspaceDO extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return Response.json(
      { error: "WorkspaceDO not implemented yet" },
      { status: 501 },
    );
  }
}
