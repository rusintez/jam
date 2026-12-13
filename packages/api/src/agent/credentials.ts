import type { CredentialStore } from "@earendil-works/pi-ai";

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
