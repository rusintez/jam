import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

export class ThreadAgent extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return Response.json(
      { error: "ThreadAgent not implemented yet" },
      { status: 501 },
    );
  }
}
