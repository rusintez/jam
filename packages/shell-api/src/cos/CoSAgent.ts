import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

export class CoSAgent extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return Response.json(
      { error: "CoSAgent not implemented yet" },
      { status: 501 },
    );
  }
}
