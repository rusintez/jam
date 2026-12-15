import { DurableObject } from "cloudflare:workers";
import { createModels } from "@earendil-works/pi-ai/models";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import { createRegistry, Harness } from "@earendil-works/pi-durable";
import { PiHarness, skills as piSkills } from "agents/harness/pi";
import * as agentSkills from "agents/skills";
import { Lifecycle } from "agents/lifecycle";
import { WebSockets } from "agents/websockets";
import { BOARD_SKILLS } from "./agent/prompts";
import { initAgentTables } from "./agent/storage";
import { credentialStore } from "./agent/credentials";
import { COMPACTION_SETTINGS } from "./agent/compaction";
import { createAgentWebSockets, installBoardTooling } from "./agent/setup";
import { AgentService } from "./agent/service";
import type { Env } from "./env";

export class BoardAgent extends DurableObject<Env> {
  private readonly models = createModels({
    credentials: credentialStore(this.env.DEEPSEEK_API_KEY),
  });
  private readonly registry = createRegistry();
  private readonly webSockets: WebSockets;
  private readonly harness: PiHarness;
  private readonly lifecycle: ReturnType<typeof Lifecycle.install>;
  private readonly services: AgentService;
  private skillsLoaded = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.models.setProvider(deepseekProvider());
    this.services = new AgentService({
      env: this.env,
      sql: () => this.ctx.storage.sql,
      broadcast: payload => this.broadcast(payload),
      schedule: task => this.ctx.waitUntil(task),
      models: this.models,
      harness: () => this.harness,
    });
    installBoardTooling({
      registry: this.registry,
      env: this.env,
      captureBoardBoundary: reason => this.services.captureBoundary(reason),
      agentTools: () => this.services.agentTools(),
      addEvent: (kind, data) => this.services.addEvent(kind, data),
    });
    this.webSockets = createAgentWebSockets({
      events: after => this.services.events(after),
    });
    this.harness = this.createHarness();
    this.lifecycle = Lifecycle.install(this)
      .use(this.webSockets)
      .use(this.harness);
    initAgentTables(this.ctx.storage.sql);
  }

  private createHarness() {
    const model =
      this.models.getModel("deepseek", "deepseek-flash") ??
      this.models.getModel("deepseek", "deepseek-v4-pro");
    if (!model) throw new Error("DeepSeek model unavailable");
    return new PiHarness({
      harness: async ({ storage, context, instrument }) => {
        this.services.agentContext = context;
        if (!this.skillsLoaded) {
          this.skillsLoaded = true;
          this.registry.install(
            await piSkills([
              agentSkills.manifest({
                id: "board-skills",
                skills: BOARD_SKILLS,
              }),
            ]),
          );
        }
        return Harness.open(
          storage,
          instrument({
            models: this.models,
            registry: this.registry,
            settings: { compaction: COMPACTION_SETTINGS },
          }),
          context,
        );
      },
      defaults: { model, thinkingLevel: "low", maxTurns: 200 },
    });
  }

  private broadcast(payload: unknown) {
    const message = JSON.stringify(payload);
    for (const connection of this.webSockets.getConnections()) {
      try {
        connection.send(message);
      } catch {
        // A disconnected connection is cleaned up by the platform.
      }
    }
  }

  async onRequest(request: Request): Promise<Response> {
    return this.services.handleRequest(request);
  }
}
