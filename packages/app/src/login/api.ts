import type { Providers, Session } from "./types";

export const noProviders: Providers = { google: false };

export const readNext = () => {
  const value = new URLSearchParams(window.location.search).get("next");
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value === "/docs" ? "/" : value;
};

export async function readProviders(): Promise<Providers> {
  const response = await fetch("/api/auth/oauth/providers");
  if (!response.ok) return noProviders;
  return (await response.json()) as Providers;
}

export async function readSession(): Promise<Session> {
  const response = await fetch("/api/auth/session");
  if (!response.ok) return { user: null, hasPasskey: false };
  return (await response.json()) as Session;
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
