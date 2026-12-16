import type { CredentialStore } from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai/models";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";

export const credentialStore = (key?: string): CredentialStore => ({
  async read(providerId) {
    return providerId === "deepseek" && key
      ? { type: "api_key", key }
      : undefined;
  },
  async list() {
    return key ? [{ providerId: "deepseek", type: "api_key" as const }] : [];
  },
  async modify(_providerId, fn) {
    return fn(key ? { type: "api_key", key } : undefined);
  },
  async delete() {},
});

export const createDeepSeekModels = (key?: string) => {
  const models = createModels({ credentials: credentialStore(key) });
  models.setProvider(deepseekProvider());
  return models;
};

export const pickDeepSeekModel = (
  models: ReturnType<typeof createDeepSeekModels>,
  modelId?: string,
) =>
  (modelId ? models.getModel("deepseek", modelId) : undefined) ??
  models.getModel("deepseek", "deepseek-flash") ??
  models.getModel("deepseek", "deepseek-v4-pro");
