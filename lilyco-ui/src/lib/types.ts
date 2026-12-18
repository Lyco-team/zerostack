export interface ForkInfo {
  name: string;
  ui_version: string;
  version: string;
}

export interface ProviderView {
  name: string;
  builtin: boolean;
  kind: string;
  base_url: string | null;
  env_var: string;
  env_set: boolean;
  key_set: boolean;
  key_masked: string | null;
  ready: boolean;
  default_model: string | null;
  api_style: string | null;
  model: string | null;
}

export interface QuickModelView {
  name: string;
  provider: string;
  model: string;
  input_token_cost: number;
  output_token_cost: number;
  context_window: number | null;
}

export interface ConfigView {
  fork: ForkInfo;
  config_path: string;
  onboarded: boolean;
  provider: string | null;
  model: string | null;
  max_tokens: number | null;
  temperature: number | null;
  context_window: number | null;
  default_prompt: string | null;
  default_permission_mode: string | null;
  providers: ProviderView[];
  quick_models: QuickModelView[];
}

export interface ModelView {
  id: string;
  display: string;
  context_length: number | null;
  input_price: number | null;
  output_price: number | null;
}

export interface ConfigUpdate {
  provider?: string;
  model?: string;
  max_tokens?: number;
  temperature?: number;
  context_window?: number;
  default_prompt?: string;
  default_permission_mode?: string;
  api_keys?: Record<string, string>;
  remove_api_keys?: string[];
  quick_models?: Record<
    string,
    {
      provider: string;
      model: string;
      input_token_cost?: number;
      output_token_cost?: number;
      context_window?: number;
    }
  >;
  remove_quick_models?: string[];
  custom_providers?: Record<
    string,
    {
      provider_type: string;
      base_url: string;
      api_key_env?: string;
      api_style?: string;
      danger_accept_invalid_certs?: boolean;
      model?: string;
    }
  >;
  remove_custom_providers?: string[];
}

export interface TestResult {
  ok: boolean;
  provider: string;
  model?: string | null;
  model_found?: boolean | null;
  models_count: number;
  latency_ms: number;
}
