import type { ConfigUpdate, ConfigView, ModelView, TestResult } from "./types";

/** Error envelope per the lilyco/rapid HTTP convention: `{"code","message","field"}`. */
export interface ApiErrorBody {
  code: string;
  message: string;
  field?: string | null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  field: string | null;
  constructor(status: number, message: string, code = "unknown_error", field: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

function authQuery(): string {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  return token ? `?token=${encodeURIComponent(token)}` : "";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = new URLSearchParams(window.location.search).get("token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) headers["X-Lilyco-Token"] = token;
  const res = await fetch(`${path}${authQuery()}`, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // non-JSON error body
  }
  if (!res.ok) {
    const body = data as Partial<ApiErrorBody> | null;
    const msg =
      (typeof body?.message === "string" && body.message) ||
      (typeof (data as { error?: string } | null)?.error === "string"
        ? (data as { error: string }).error
        : "") ||
      (text ? text.slice(0, 200) : `HTTP ${res.status}`);
    const code = typeof body?.code === "string" && body.code ? body.code : `http_${res.status}`;
    const field = typeof body?.field === "string" ? body.field : null;
    throw new ApiError(res.status, msg, code, field);
  }
  return data as T;
}

export const api = {
  config: () => request<ConfigView>("/api/config"),
  updateConfig: (upd: ConfigUpdate) =>
    request<ConfigView>("/api/config", { method: "PUT", body: JSON.stringify(upd) }),
  fetchModels: (provider: string, apiKey?: string) =>
    request<{ provider: string; models: ModelView[] }>("/api/providers/models", {
      method: "POST",
      body: JSON.stringify({ provider, api_key: apiKey || null }),
    }),
  testProvider: (provider: string, model?: string, apiKey?: string) =>
    request<TestResult>("/api/providers/test", {
      method: "POST",
      body: JSON.stringify({ provider, model: model || null, api_key: apiKey || null }),
    }),
  switchModel: (provider: string, model: string, quickModel?: string) =>
    request<ConfigView>("/api/switch-model", {
      method: "POST",
      body: JSON.stringify({ provider, model, quick_model: quickModel || null }),
    }),
  upsertQuickModel: (name: string, provider: string, model: string, input_token_cost?: number, output_token_cost?: number, context_window?: number) =>
    request<ConfigView>("/api/quick-models", {
      method: "POST",
      body: JSON.stringify({ name, provider, model, input_token_cost, output_token_cost, context_window }),
    }),
  deleteQuickModel: (name: string) =>
    request<ConfigView>(`/api/quick-models/${encodeURIComponent(name)}`, { method: "DELETE" }),
  completeOnboarding: () =>
    request<{ onboarded: boolean }>("/api/onboarding/complete", { method: "POST" }),
  resetOnboarding: () =>
    request<{ onboarded: boolean }>("/api/onboarding/reset", { method: "POST" }),
};
