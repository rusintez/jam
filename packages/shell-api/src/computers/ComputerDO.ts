import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";

export class ComputerDO extends DurableObject<Env> {
  async fetch(): Promise<Response> {
    return Response.json(
      { error: "ComputerDO not implemented yet" },
      { status: 501 },
    );
  }
}
