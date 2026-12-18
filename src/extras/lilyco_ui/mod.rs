//! lilyco-ui: embedded web front-end for zerostack configuration, onboarding,
//! provider model discovery and model switching.
//!
//! The UI is a React + Tailwind v4 + shadcn/ui app (built from `lilyco-ui/`
//! and embedded into the binary as static assets). The Rust side exposes a
//! small JSON API under `/api/*` that reads and writes the global config file
//! through [`crate::config::save_config`], never returning API keys in clear.

use std::collections::HashMap;
use std::io;
use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;

use axum::body::Body;
use axum::extract::{Path, Request, State};
use axum::http::{StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use compact_str::CompactString;
use include_dir::{Dir, include_dir};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::auth::ProviderKind;
use crate::cli::Cli;
use crate::config::{self, ApiStyle, Config, CustomProviderConfig, QuickModelConfig};
use crate::provider::{self, ModelEntry};
use crate::session::storage;

pub const DEFAULT_HOST: &str = "127.0.0.1";
pub const DEFAULT_PORT: u16 = 38765;
pub const LILYCO_UI_VERSION: &str = "0.1.0";

static FRONTEND: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/lilyco-ui/dist");

/// Built-in providers in the order the UI presents them.
pub const BUILTIN_PROVIDERS: [ProviderKind; 7] = [
    ProviderKind::OpenRouter,
    ProviderKind::OpenAI,
    ProviderKind::Anthropic,
    ProviderKind::Gemini,
    ProviderKind::Ollama,
    ProviderKind::OpencodeZen,
    ProviderKind::OpencodeGo,
];

// ───────────────────────────── config views ─────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct ForkInfo {
    pub name: &'static str,
    pub ui_version: &'static str,
    pub version: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProviderView {
    pub name: String,
    pub builtin: bool,
    pub kind: String,
    pub base_url: Option<String>,
    pub env_var: String,
    pub env_set: bool,
    pub key_set: bool,
    pub key_masked: Option<String>,
    /// True when a request can be attempted without adding a key first
    /// (key in config/env, keyless Ollama, keyless OpenCode Zen free tier,
    /// or a custom keyless gateway).
    pub ready: bool,
    pub default_model: Option<String>,
    pub api_style: Option<String>,
    pub model: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct QuickModelView {
    pub name: String,
    pub provider: String,
    pub model: String,
    pub input_token_cost: f64,
    pub output_token_cost: f64,
    pub context_window: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConfigView {
    pub fork: ForkInfo,
    pub config_path: String,
    pub onboarded: bool,
    pub provider: Option<String>,
    pub model: Option<String>,
    pub max_tokens: Option<u64>,
    pub temperature: Option<f64>,
    pub context_window: Option<u64>,
    pub default_prompt: Option<String>,
    pub default_permission_mode: Option<String>,
    pub providers: Vec<ProviderView>,
    pub quick_models: Vec<QuickModelView>,
}

fn env_is_set(name: &str) -> bool {
    !name.is_empty() && std::env::var(name).map(|v| !v.is_empty()).unwrap_or(false)
}

/// Mask an API key for display: first 4 chars + `****`, never the tail.
pub fn mask_key(key: &str) -> String {
    let chars: Vec<char> = key.chars().collect();
    if chars.is_empty() {
        return String::new();
    }
    if chars.len() <= 8 {
        return "****".to_string();
    }
    let head: String = chars[..4].iter().collect();
    format!("{head}****")
}

fn key_for<'a>(cfg: &'a Config, lookup: &str) -> Option<&'a str> {
    cfg.api_keys
        .as_ref()
        .and_then(|m| m.get(lookup))
        .map(|s| s.as_str())
        .filter(|s| !s.is_empty())
}

/// Build the provider list for the UI from a config snapshot.
pub fn provider_views(cfg: &Config) -> Vec<ProviderView> {
    let mut out = Vec::new();
    for kind in BUILTIN_PROVIDERS {
        let slug = kind.slug();
        let env_var = kind.env_var().to_string();
        let key = key_for(cfg, slug);
        let env_set = env_is_set(&env_var);
        let ready = key.is_some()
            || env_set
            || matches!(kind, ProviderKind::Ollama | ProviderKind::OpencodeZen);
        out.push(ProviderView {
            name: slug.to_string(),
            builtin: true,
            kind: slug.to_string(),
            base_url: match kind {
                ProviderKind::OpencodeZen => Some(format!("{}/v1", provider::OPENCODE_ZEN_ROOT)),
                ProviderKind::OpencodeGo => Some(format!("{}/v1", provider::OPENCODE_GO_ROOT)),
                _ => None,
            },
            env_var,
            env_set,
            key_set: key.is_some(),
            key_masked: key.map(mask_key),
            ready,
            default_model: provider::default_model_for_provider(slug, cfg).map(|(m, _)| m),
            api_style: None,
            model: None,
        });
    }
    if let Some(custom) = &cfg.custom_providers {
        let mut names: Vec<&String> = custom.keys().collect();
        names.sort();
        for name in names {
            let c = &custom[name];
            let env_var = c
                .api_key_env
                .as_ref()
                .map(|s| s.to_string())
                .unwrap_or_default();
            let key = key_for(cfg, name);
            let env_set = env_is_set(&env_var);
            let ready = key.is_some() || env_set || env_var.is_empty();
            out.push(ProviderView {
                name: name.clone(),
                builtin: false,
                kind: c.provider_type.to_string(),
                base_url: Some(c.base_url.clone()),
                env_var,
                env_set,
                key_set: key.is_some(),
                key_masked: key.map(mask_key),
                ready,
                default_model: c.model.as_ref().map(|m| m.to_string()),
                api_style: c.api_style.map(|s| match s {
                    ApiStyle::Responses => "responses".to_string(),
                    ApiStyle::Completions => "completions".to_string(),
                }),
                model: c.model.as_ref().map(|m| m.to_string()),
            });
        }
    }
    out
}

pub fn quick_model_views(cfg: &Config) -> Vec<QuickModelView> {
    let mut out: Vec<QuickModelView> = cfg
        .quick_models
        .as_ref()
        .map(|m| {
            m.iter()
                .map(|(name, q)| QuickModelView {
                    name: name.clone(),
                    provider: q.provider.to_string(),
                    model: q.model.to_string(),
                    input_token_cost: q.input_token_cost,
                    output_token_cost: q.output_token_cost,
                    context_window: q.context_window,
                })
                .collect()
        })
        .unwrap_or_default();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    out
}

/// Build the full config view shown by the UI. The key is never included in
/// clear — only `key_masked` and `key_set`.
pub fn config_view(cfg: &Config, onboarded: bool) -> ConfigView {
    ConfigView {
        fork: ForkInfo {
            name: "lilyco",
            ui_version: LILYCO_UI_VERSION,
            version: env!("CARGO_PKG_VERSION"),
        },
        config_path: config::config_file_path().display().to_string(),
        onboarded,
        provider: cfg.provider.as_ref().map(|s| s.to_string()),
        model: cfg.model.as_ref().map(|s| s.to_string()),
        max_tokens: cfg.max_tokens,
        temperature: cfg.temperature,
        context_window: cfg.context_window,
        default_prompt: cfg.default_prompt.as_ref().map(|s| s.to_string()),
        default_permission_mode: cfg.default_permission_mode.clone(),
        providers: provider_views(cfg),
        quick_models: quick_model_views(cfg),
    }
}

// ───────────────────────────── UI state ─────────────────────────────

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct UiState {
    #[serde(default)]
    pub onboarded: bool,
}

pub fn state_path() -> PathBuf {
    storage::data_dir().join("lilyco-ui-state.json")
}

pub fn load_state_from(path: &std::path::Path) -> UiState {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_state_to(path: &std::path::Path, state: &UiState) -> io::Result<()> {
    let body = serde_json::to_string_pretty(state).map_err(io::Error::other)?;
    crate::fs::atomic_write_sync(path, body, Some(0o600))
}

pub fn load_state() -> UiState {
    load_state_from(&state_path())
}

pub fn save_state(state: &UiState) -> io::Result<()> {
    save_state_to(&state_path(), state)
}

// ───────────────────────────── config updates ─────────────────────────────

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct QuickModelInput {
    pub provider: String,
    pub model: String,
    pub input_token_cost: Option<f64>,
    pub output_token_cost: Option<f64>,
    pub context_window: Option<u64>,
    pub temperature: Option<f64>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct CustomProviderInput {
    pub provider_type: String,
    pub base_url: String,
    pub api_key_env: Option<String>,
    pub api_style: Option<String>,
    pub danger_accept_invalid_certs: Option<bool>,
    pub model: Option<String>,
    pub timeout_secs: Option<u64>,
    pub headers: HashMap<String, String>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(default)]
pub struct ConfigUpdate {
    pub provider: Option<String>,
    pub model: Option<String>,
    pub max_tokens: Option<u64>,
    pub temperature: Option<f64>,
    pub context_window: Option<u64>,
    pub default_prompt: Option<String>,
    pub default_permission_mode: Option<String>,
    /// New plaintext keys to store, keyed by provider name.
    pub api_keys: HashMap<String, String>,
    pub remove_api_keys: Vec<String>,
    pub quick_models: HashMap<String, QuickModelInput>,
    pub remove_quick_models: Vec<String>,
    pub custom_providers: HashMap<String, CustomProviderInput>,
    pub remove_custom_providers: Vec<String>,
}

fn non_empty_opt(v: Option<String>) -> Option<CompactString> {
    v.and_then(|s| {
        let t = s.trim().to_string();
        (!t.is_empty()).then(|| CompactString::new(t))
    })
}

fn provider_known(cfg: &Config, name: &str) -> bool {
    provider::parse_provider(name).is_some()
        || cfg
            .custom_providers
            .as_ref()
            .is_some_and(|m| m.contains_key(name))
}

fn validate_quick_model(cfg: &Config, name: &str, q: &QuickModelInput) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("quick model name must not be empty".to_string());
    }
    if q.provider.trim().is_empty() {
        return Err(format!("quick model '{name}': provider is required"));
    }
    if !provider_known(cfg, q.provider.trim()) {
        return Err(format!(
            "quick model '{name}': unknown provider '{}'",
            q.provider
        ));
    }
    if q.model.trim().is_empty() {
        return Err(format!("quick model '{name}': model is required"));
    }
    if let Some(t) = q.temperature
        && !(0.0..=2.0).contains(&t)
    {
        return Err(format!(
            "quick model '{name}': temperature must be between 0 and 2"
        ));
    }
    Ok(())
}

fn validate_custom_provider(name: &str, c: &CustomProviderInput) -> Result<(), String> {
    if name.trim().is_empty() {
        return Err("custom provider name must not be empty".to_string());
    }
    if ProviderKind::from_name(c.provider_type.trim()).is_none() {
        return Err(format!(
            "custom provider '{name}': unknown provider_type '{}' (valid: openrouter, openai, anthropic, gemini, ollama, opencode-zen, opencode-go)",
            c.provider_type
        ));
    }
    if !(c.base_url.starts_with("http://") || c.base_url.starts_with("https://")) {
        return Err(format!(
            "custom provider '{name}': base_url must start with http:// or https://"
        ));
    }
    if let Some(style) = c.api_style.as_deref()
        && !matches!(style, "responses" | "completions")
    {
        return Err(format!(
            "custom provider '{name}': api_style must be 'responses' or 'completions'"
        ));
    }
    Ok(())
}

/// Apply a UI update onto a global config snapshot, validating every field.
/// Pure: `cfg` is only modified when the whole update is valid.
pub fn apply_config_update(cfg: &mut Config, upd: &ConfigUpdate) -> Result<(), String> {
    let mut next = cfg.clone();

    // Custom providers first so quick models / provider validation can see them.
    if !upd.remove_custom_providers.is_empty()
        && let Some(map) = next.custom_providers.as_mut()
    {
        for name in &upd.remove_custom_providers {
            map.remove(name);
        }
    }
    for (name, c) in &upd.custom_providers {
        validate_custom_provider(name, c)?;
        let api_style = match c.api_style.as_deref() {
            Some("responses") => Some(ApiStyle::Responses),
            Some("completions") => Some(ApiStyle::Completions),
            _ => None,
        };
        let entry = CustomProviderConfig {
            provider_type: CompactString::new(c.provider_type.trim()),
            base_url: c.base_url.trim().to_string(),
            api_key_env: non_empty_opt(c.api_key_env.clone()),
            danger_accept_invalid_certs: c.danger_accept_invalid_certs,
            api_style,
            headers: c.headers.clone(),
            timeout_secs: c.timeout_secs,
            model: non_empty_opt(c.model.clone()),
        };
        next.custom_providers
            .get_or_insert_with(HashMap::new)
            .insert(name.clone(), entry);
    }

    // Quick models.
    if !upd.remove_quick_models.is_empty()
        && let Some(map) = next.quick_models.as_mut()
    {
        for name in &upd.remove_quick_models {
            map.remove(name);
        }
    }
    for (name, q) in &upd.quick_models {
        validate_quick_model(&next, name, q)?;
        let map = next.quick_models.get_or_insert_with(HashMap::new);
        match map.get_mut(name) {
            Some(existing) => {
                existing.provider = CompactString::new(q.provider.trim());
                existing.model = CompactString::new(q.model.trim());
                if let Some(v) = q.input_token_cost {
                    existing.input_token_cost = v;
                }
                if let Some(v) = q.output_token_cost {
                    existing.output_token_cost = v;
                }
                if let Some(v) = q.context_window {
                    existing.context_window = Some(v);
                }
                if let Some(v) = q.temperature {
                    existing.temperature = Some(v);
                }
            }
            None => {
                map.insert(
                    name.clone(),
                    QuickModelConfig {
                        provider: CompactString::new(q.provider.trim()),
                        model: CompactString::new(q.model.trim()),
                        input_token_cost: q.input_token_cost.unwrap_or(0.0),
                        output_token_cost: q.output_token_cost.unwrap_or(0.0),
                        reserve_tokens: None,
                        temperature: q.temperature,
                        extra_body: None,
                        context_window: q.context_window,
                    },
                );
            }
        }
    }

    // API keys: set new values, then remove requested ones.
    for (name, key) in &upd.api_keys {
        let key = key.trim();
        if !key.is_empty() {
            next.api_keys
                .get_or_insert_with(HashMap::new)
                .insert(name.clone(), key.to_string());
        }
    }
    if !upd.remove_api_keys.is_empty()
        && let Some(keys) = next.api_keys.as_mut()
    {
        for name in &upd.remove_api_keys {
            keys.remove(name);
        }
    }

    // Scalar settings.
    if let Some(provider) = &upd.provider {
        let provider = provider.trim();
        if !provider_known(&next, provider) {
            return Err(format!("unknown provider '{}'", provider));
        }
        next.provider = Some(CompactString::new(provider));
    }
    if let Some(model) = &upd.model {
        let model = model.trim();
        if model.is_empty() {
            return Err("model must not be empty".to_string());
        }
        next.model = Some(CompactString::new(model));
    }
    if let Some(mt) = upd.max_tokens {
        if mt == 0 {
            return Err("max_tokens must be greater than 0".to_string());
        }
        next.max_tokens = Some(mt);
    }
    if let Some(t) = upd.temperature {
        if !(0.0..=2.0).contains(&t) {
            return Err("temperature must be between 0 and 2".to_string());
        }
        next.temperature = Some(t);
    }
    if let Some(cw) = upd.context_window {
        if cw == 0 {
            return Err("context_window must be greater than 0".to_string());
        }
        next.context_window = Some(cw);
    }
    if let Some(p) = &upd.default_prompt {
        if p.trim().is_empty() {
            return Err("default_prompt must not be empty".to_string());
        }
        next.default_prompt = Some(CompactString::new(p.trim()));
    }
    if let Some(m) = &upd.default_permission_mode {
        if m.trim().is_empty() {
            return Err("default_permission_mode must not be empty".to_string());
        }
        next.default_permission_mode = Some(m.trim().to_string());
    }

    // Final consistency check: the active provider must be resolvable.
    if let Some(provider) = next.provider.as_ref()
        && !provider_known(&next, provider)
    {
        return Err(format!("active provider '{}' is not configured", provider));
    }

    *cfg = next;
    Ok(())
}

// ───────────────────────────── model discovery ─────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub struct ModelView {
    pub id: String,
    pub display: String,
    pub context_length: Option<u32>,
    pub input_price: Option<f64>,
    pub output_price: Option<f64>,
}

impl From<ModelEntry> for ModelView {
    fn from(e: ModelEntry) -> Self {
        ModelView {
            id: e.id,
            display: e.display,
            context_length: e.context_length,
            input_price: e.input_price,
            output_price: e.output_price,
        }
    }
}

/// Fetch the live model list for `provider_name`. `api_key_override` lets the
/// onboarding wizard test a key before it is saved to config.
pub async fn fetch_provider_models(
    cfg: &Config,
    provider_name: &str,
    api_key_override: Option<&str>,
) -> Result<Vec<ModelView>, String> {
    let provider_name = provider_name.trim();
    let custom_map = cfg.custom_providers_map();
    let is_custom = custom_map.contains_key(provider_name);
    if !is_custom && provider::parse_provider(provider_name).is_none() {
        return Err(format!("unknown provider '{provider_name}'"));
    }
    let override_key = api_key_override.filter(|k| !k.trim().is_empty());

    let mut entries: Vec<ModelEntry> = if is_custom {
        let (mut models, pricing) = provider::fetch_custom_models_raw(
            provider_name,
            override_key,
            &custom_map,
            cfg.api_keys.as_ref(),
        )
        .await
        .map_err(|e| e.to_string())?;
        for entry in &mut models {
            if let Some(info) = pricing.get(&entry.id) {
                entry.input_price = Some(info.input_cost);
                entry.output_price = Some(info.output_cost);
            }
        }
        models
    } else {
        let client = provider::create_client(
            provider_name,
            override_key,
            &custom_map,
            cfg.api_keys.as_ref(),
        )
        .map_err(|e| e.to_string())?;
        let mut models = client.list_models().await.map_err(|e| e.to_string())?;
        if provider_name == "openrouter"
            && let Ok(prices) = provider::fetch_live_model_info(
                provider_name,
                override_key,
                &custom_map,
                cfg.api_keys.as_ref(),
            )
            .await
        {
            for entry in &mut models {
                if let Some(info) = prices.get(&entry.id) {
                    entry.input_price = Some(info.input_cost);
                    entry.output_price = Some(info.output_cost);
                }
            }
        }
        models
    };

    entries.retain(provider::is_agent_model);
    provider::filter_minimax_choices(provider_name, custom_map.get(provider_name), &mut entries);
    entries.sort_by_key(|a| a.id.to_lowercase());
    Ok(entries.into_iter().map(ModelView::from).collect())
}

// ───────────────────────────── HTTP layer ─────────────────────────────

struct AppState {
    token: Option<String>,
    loopback: bool,
}

/// Error envelope following the Lilyco HTTP API convention
/// (`docs/rapid/reference/api.md`): top-level `code` (stable machine code),
/// `message` (English, human readable), `field` (`null` for non-field errors).
struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
    field: Option<String>,
}

impl ApiError {
    fn new(status: StatusCode, code: &'static str, msg: impl Into<String>) -> Self {
        Self {
            status,
            code,
            message: msg.into(),
            field: None,
        }
    }
    fn with_field(mut self, field: impl Into<String>) -> Self {
        self.field = Some(field.into());
        self
    }
    /// 422 `invalid_field`: business validation failure; `field` identifies the
    /// offending config key when it can be derived from the validation message.
    fn invalid_field(msg: impl Into<String>) -> Self {
        let msg = msg.into();
        let field = if msg.starts_with("quick model name") {
            Some("quick_models.name")
        } else if msg.starts_with("custom provider name") {
            Some("providers.name")
        } else if msg.starts_with("model must") {
            Some("model")
        } else if msg.starts_with("max_tokens") {
            Some("max_tokens")
        } else if msg.starts_with("temperature") {
            Some("temperature")
        } else if msg.starts_with("context_window") {
            Some("context_window")
        } else if msg.starts_with("default_prompt") {
            Some("default_prompt")
        } else if msg.starts_with("default_permission_mode") {
            Some("default_permission_mode")
        } else {
            None
        };
        let err = Self::new(StatusCode::UNPROCESSABLE_ENTITY, "invalid_field", msg);
        match field {
            Some(f) => err.with_field(f),
            None => err,
        }
    }
    /// 404 `not_found`.
    fn not_found(msg: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, "not_found", msg)
    }
    /// 500 `storage_failure`: reading/writing config or UI state failed.
    fn internal(msg: impl Into<String>) -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, "storage_failure", msg)
    }
    /// 502 `upstream_error`: the model provider rejected or failed the request.
    fn upstream(msg: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_GATEWAY, "upstream_error", msg)
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(json!({
                "code": self.code,
                "message": self.message,
                "field": self.field,
            })),
        )
            .into_response()
    }
}

type ApiResult<T> = Result<T, ApiError>;

fn load_global() -> ApiResult<Config> {
    config::load_global_config()
        .map_err(|e| ApiError::internal(format!("failed to read config: {e}")))
}

fn save_global(cfg: &Config) -> ApiResult<()> {
    config::save_config(cfg).map_err(|e| ApiError::internal(format!("failed to save config: {e}")))
}

fn current_view() -> ApiResult<ConfigView> {
    let cfg = load_global()?;
    Ok(config_view(&cfg, load_state().onboarded))
}

async fn guard(State(state): State<Arc<AppState>>, req: Request, next: Next) -> Response {
    if state.loopback {
        let host = req
            .headers()
            .get(header::HOST)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        let hostname = host
            .split(':')
            .next()
            .unwrap_or("")
            .trim_matches(|c| c == '[' || c == ']');
        if !matches!(hostname, "localhost" | "127.0.0.1" | "::1") {
            return ApiError::new(StatusCode::FORBIDDEN, "forbidden_host", "Host not allowed")
                .into_response();
        }
    }
    if let Some(expected) = &state.token {
        let header_token = req
            .headers()
            .get("x-lilyco-token")
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let query_token = req.uri().query().and_then(|q| {
            q.split('&').find_map(|kv| {
                let mut it = kv.splitn(2, '=');
                match (it.next(), it.next()) {
                    (Some("token"), Some(v)) => Some(v.to_string()),
                    _ => None,
                }
            })
        });
        let provided = header_token.or(query_token);
        if provided.as_deref() != Some(expected.as_str()) {
            return ApiError::new(
                StatusCode::UNAUTHORIZED,
                "unauthorized",
                "Invalid or missing token",
            )
            .into_response();
        }
    }
    next.run(req).await
}

fn mime_for(name: &str) -> &'static str {
    let ext = name.rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "ttf" => "font/ttf",
        "wasm" => "application/wasm",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn index_response() -> Response {
    match FRONTEND.get_file("index.html") {
        Some(file) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
            .header(header::CACHE_CONTROL, "no-cache")
            .body(Body::from(file.contents().to_vec()))
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response()),
        None => (StatusCode::NOT_FOUND, "lilyco-ui assets are not built").into_response(),
    }
}

fn serve_file(name: &str) -> Response {
    // Reject path traversal outright.
    if name.contains("..") || name.starts_with('/') {
        return StatusCode::NOT_FOUND.into_response();
    }
    match FRONTEND.get_file(name) {
        Some(file) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, mime_for(name))
            .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
            .body(Body::from(file.contents().to_vec()))
            .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response()),
        None => ApiError::not_found("asset not found").into_response(),
    }
}

async fn index() -> Response {
    index_response()
}

async fn static_asset(Path(path): Path<String>) -> Response {
    serve_file(&format!("assets/{path}"))
}

async fn fallback(_req: Request) -> Response {
    ApiError::not_found("not found").into_response()
}

async fn method_not_allowed() -> ApiError {
    ApiError::new(
        StatusCode::METHOD_NOT_ALLOWED,
        "method_not_allowed",
        "method not allowed for this path",
    )
}

/// `GET /healthz` — liveness probe (no config access).
async fn healthz() -> Json<serde_json::Value> {
    Json(json!({ "status": "ok" }))
}

/// `GET /readyz` — readiness probe: config file must be readable.
async fn readyz() -> ApiResult<Json<serde_json::Value>> {
    load_global()?;
    Ok(Json(json!({ "status": "ready" })))
}

/// `GET /themes` — themes advertised by the UI and the zerostack TUI theme dir.
async fn themes() -> ApiResult<Json<serde_json::Value>> {
    let mut list = vec![
        json!({ "id": "system", "name": "Follow system", "source": "lilyco-ui" }),
        json!({ "id": "dark", "name": "Dark", "source": "lilyco-ui" }),
        json!({ "id": "light", "name": "Light", "source": "lilyco-ui" }),
    ];
    let dir = storage::data_dir().join("themes");
    if let Ok(entries) = std::fs::read_dir(&dir) {
        let mut names: Vec<String> = entries
            .filter_map(|e| e.ok())
            .filter_map(|e| {
                let path = e.path();
                (path.extension().and_then(|x| x.to_str()) == Some("json")).then(|| {
                    path.file_stem()
                        .and_then(|s| s.to_str())
                        .map(|s| s.to_string())
                })?
            })
            .collect();
        names.sort();
        for name in names {
            list.push(json!({ "id": name, "name": name, "source": "zerostack" }));
        }
    }
    Ok(Json(json!({ "themes": list })))
}

/// `GET /openapi.json` — OpenAPI 3.1 contract for the lilyco-ui API.
async fn openapi_json() -> Json<serde_json::Value> {
    Json(openapi_doc())
}

/// `GET /llms.txt` — plain-text operation map for agents.
async fn llms_txt() -> Response {
    const BODY: &str = "Lilyco UI API (zerostack lilyco fork, lilyco-ui @VER@)\n\nOperations:\n- GET /healthz — liveness probe\n- GET /readyz — readiness probe\n- GET /api/health — version, config path, current provider/model, onboarding flag\n- GET /api/config — configuration view (API keys masked)\n- PUT /api/config — update configuration (JSON body, validated, atomic write)\n- POST /api/providers/models — {\"provider\":\"...\",\"api_key\":\"...?\"} fetch live model list\n- POST /api/providers/test — {\"provider\":\"...\",\"model\":\"...?\",\"api_key\":\"...?\"} test key/connectivity\n- POST /api/switch-model — {\"provider\":\"...\",\"model\":\"...\",\"quick_model\":\"...?\"} switch default model\n- POST /api/quick-models — upsert a quick model\n- DELETE /api/quick-models/{name} — delete a quick model\n- GET /api/onboarding — onboarding state\n- POST /api/onboarding/complete — mark onboarding complete\n- POST /api/onboarding/reset — reset onboarding\n- GET /themes — themes\n- GET /openapi.json — OpenAPI 3.1 contract\n- GET /.well-known/agent.json — agent card\n\nErrors are JSON: {\"code\":\"...\",\"message\":\"...\",\"field\":null|\"name\"}.\n";
    let body = BODY.replace("@VER@", LILYCO_UI_VERSION);
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from(body))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

/// `GET /.well-known/agent.json` — Lilyco agent card describing this Web app.
async fn agent_card() -> Json<serde_json::Value> {
    Json(json!({
        "name": "lilyco-ui",
        "description": "Web configuration, onboarding, model discovery and switching front-end for the Lilyco fork of zerostack",
        "version": LILYCO_UI_VERSION,
        "protocol": "lilyco-web/1",
        "endpoints": {
            "openapi": "/openapi.json",
            "llms": "/llms.txt",
            "themes": "/themes",
            "health": "/healthz",
            "ready": "/readyz"
        },
        "capabilities": [
            "config.read", "config.write", "providers.list", "providers.models",
            "providers.test", "model.switch", "quick_models.write", "onboarding"
        ]
    }))
}

/// OpenAPI 3.1 document (contract for the `/api/*` surface).
pub fn openapi_doc() -> serde_json::Value {
    let error_resp = |desc: &str| {
        json!({
            "description": desc,
            "content": { "application/json": { "schema": { "$ref": "#/components/schemas/Error" } } }
        })
    };
    json!({
        "openapi": "3.1.0",
        "info": {
            "title": "lilyco-ui API",
            "version": LILYCO_UI_VERSION,
            "description": "lilyco-ui: configuration, onboarding, model discovery and switching for the Lilyco fork of zerostack. All errors use {code, message, field}. API keys are never returned in clear."
        },
        "paths": {
            "/healthz": { "get": { "operationId": "healthz", "summary": "Liveness probe", "responses": { "200": { "description": "ok" } } } },
            "/readyz": { "get": { "operationId": "readyz", "summary": "Readiness probe", "responses": { "200": { "description": "ready" }, "500": error_resp("Config unreadable") } } },
            "/api/health": { "get": { "operationId": "getHealth", "summary": "Version, config path, current provider/model, onboarding", "responses": { "200": { "description": "Health", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/Health" } } } } } } },
            "/api/config": {
                "get": { "operationId": "getConfig", "summary": "Configuration view (keys masked)", "responses": { "200": { "description": "Config view", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigView" } } } } } },
                "put": { "operationId": "updateConfig", "summary": "Update configuration", "requestBody": { "required": true, "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigUpdate" } } } }, "responses": { "200": { "description": "Updated config view", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigView" } } } }, "422": error_resp("Validation failed") } }
            },
            "/api/providers/models": { "post": { "operationId": "fetchProviderModels", "summary": "Fetch live model list from a provider", "requestBody": { "required": true, "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ModelsRequest" } } } }, "responses": { "200": { "description": "Model list", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ModelsResponse" } } } }, "502": error_resp("Upstream provider error") } } },
            "/api/providers/test": { "post": { "operationId": "testProvider", "summary": "Test provider key and connectivity", "requestBody": { "required": true, "content": { "application/json": { "schema": { "$ref": "#/components/schemas/TestRequest" } } } }, "responses": { "200": { "description": "Test result", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/TestResult" } } } }, "502": error_resp("Upstream provider error") } } },
            "/api/switch-model": { "post": { "operationId": "switchModel", "summary": "Switch the default provider/model", "requestBody": { "required": true, "content": { "application/json": { "schema": { "$ref": "#/components/schemas/SwitchModelRequest" } } } }, "responses": { "200": { "description": "Updated config view", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigView" } } } }, "422": error_resp("Validation failed") } } },
            "/api/quick-models": { "post": { "operationId": "upsertQuickModel", "summary": "Upsert a quick model", "requestBody": { "required": true, "content": { "application/json": { "schema": { "$ref": "#/components/schemas/QuickModelRequest" } } } }, "responses": { "200": { "description": "Updated config view", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigView" } } } }, "422": error_resp("Validation failed") } } },
            "/api/quick-models/{name}": { "delete": { "operationId": "deleteQuickModel", "summary": "Delete a quick model", "parameters": [{ "name": "name", "in": "path", "required": true, "schema": { "type": "string" } }], "responses": { "200": { "description": "Updated config view", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/ConfigView" } } } } } } },
            "/api/onboarding": { "get": { "operationId": "getOnboarding", "summary": "Onboarding state", "responses": { "200": { "description": "State", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/UiState" } } } } } } },
            "/api/onboarding/complete": { "post": { "operationId": "completeOnboarding", "summary": "Mark onboarding complete", "responses": { "200": { "description": "State", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/UiState" } } } } } } },
            "/api/onboarding/reset": { "post": { "operationId": "resetOnboarding", "summary": "Reset onboarding", "responses": { "200": { "description": "State", "content": { "application/json": { "schema": { "$ref": "#/components/schemas/UiState" } } } } } } },
            "/themes": { "get": { "operationId": "listThemes", "summary": "Available themes", "responses": { "200": { "description": "Themes", "content": { "application/json": { "schema": { "type": "object" } } } } } } },
            "/openapi.json": { "get": { "operationId": "openapiDocument", "summary": "OpenAPI 3.1 contract (this document)", "responses": { "200": { "description": "OpenAPI document", "content": { "application/json": { "schema": { "type": "object" } } } } } } },
            "/llms.txt": { "get": { "operationId": "llmsTxt", "summary": "Plain-text operation guide for LLM/agent clients", "responses": { "200": { "description": "Text", "content": { "text/plain": { "schema": { "type": "string" } } } } } } },
            "/.well-known/agent.json": { "get": { "operationId": "agentCard", "summary": "Agent card describing capabilities and entry points", "responses": { "200": { "description": "Agent card", "content": { "application/json": { "schema": { "type": "object" } } } } } } }
        },
        "components": {
            "schemas": {
                "Error": {
                    "type": "object",
                    "required": ["code", "message", "field"],
                    "properties": {
                        "code": { "type": "string", "description": "Stable machine code (e.g. invalid_field, not_found, storage_failure, upstream_error)" },
                        "message": { "type": "string" },
                        "field": { "type": ["string", "null"] }
                    }
                },
                "Health": {
                    "type": "object",
                    "properties": {
                        "ok": { "type": "boolean" }, "fork": { "type": "string" },
                        "ui_version": { "type": "string" }, "version": { "type": "string" },
                        "config_path": { "type": "string" }, "provider": { "type": ["string", "null"] },
                        "model": { "type": ["string", "null"] }, "onboarded": { "type": "boolean" }
                    }
                },
                "UiState": { "type": "object", "properties": { "onboarded": { "type": "boolean" } } },
                "ConfigView": { "type": "object", "description": "Masked configuration view; API keys are only exposed as key_set/key_masked." },
                "ConfigUpdate": {
                    "type": "object",
                    "properties": {
                        "provider": { "type": "string" }, "model": { "type": "string" },
                        "max_tokens": { "type": "integer", "minimum": 1 },
                        "temperature": { "type": "number", "minimum": 0, "maximum": 2 },
                        "context_window": { "type": "integer", "minimum": 1 },
                        "default_prompt": { "type": "string" }, "default_permission_mode": { "type": "string" },
                        "api_keys": { "type": "object", "additionalProperties": { "type": "string" } },
                        "remove_api_keys": { "type": "array", "items": { "type": "string" } },
                        "quick_models": { "type": "object" }, "remove_quick_models": { "type": "array", "items": { "type": "string" } },
                        "custom_providers": { "type": "object" }, "remove_custom_providers": { "type": "array", "items": { "type": "string" } }
                    }
                },
                "ModelsRequest": { "type": "object", "required": ["provider"], "properties": { "provider": { "type": "string" }, "api_key": { "type": ["string", "null"] } } },
                "ModelsResponse": { "type": "object", "properties": { "provider": { "type": "string" }, "models": { "type": "array", "items": { "type": "object", "properties": { "id": { "type": "string" }, "display": { "type": "string" }, "context_length": { "type": ["integer", "null"] }, "input_price": { "type": ["number", "null"] }, "output_price": { "type": ["number", "null"] } } } } } },
                "TestRequest": { "type": "object", "required": ["provider"], "properties": { "provider": { "type": "string" }, "model": { "type": ["string", "null"] }, "api_key": { "type": ["string", "null"] } } },
                "TestResult": { "type": "object", "properties": { "ok": { "type": "boolean" }, "provider": { "type": "string" }, "model": { "type": ["string", "null"] }, "model_found": { "type": ["boolean", "null"] }, "models_count": { "type": "integer" }, "latency_ms": { "type": "integer" } } },
                "SwitchModelRequest": { "type": "object", "required": ["provider", "model"], "properties": { "provider": { "type": "string" }, "model": { "type": "string" }, "quick_model": { "type": ["string", "null"] } } },
                "QuickModelRequest": { "type": "object", "required": ["name", "provider", "model"], "properties": { "name": { "type": "string" }, "provider": { "type": "string" }, "model": { "type": "string" }, "input_token_cost": { "type": "number" }, "output_token_cost": { "type": "number" }, "context_window": { "type": "integer" }, "temperature": { "type": "number" } } }
            }
        }
    })
}

async fn health() -> ApiResult<Json<serde_json::Value>> {
    let cfg = load_global()?;
    Ok(Json(json!({
        "ok": true,
        "fork": "lilyco",
        "ui_version": LILYCO_UI_VERSION,
        "version": env!("CARGO_PKG_VERSION"),
        "config_path": config::config_file_path().display().to_string(),
        "provider": cfg.provider,
        "model": cfg.model,
        "onboarded": load_state().onboarded,
    })))
}

async fn get_config() -> ApiResult<Json<ConfigView>> {
    Ok(Json(current_view()?))
}

async fn put_config(Json(upd): Json<ConfigUpdate>) -> ApiResult<Json<ConfigView>> {
    let mut cfg = load_global()?;
    apply_config_update(&mut cfg, &upd).map_err(ApiError::invalid_field)?;
    save_global(&cfg)?;
    Ok(Json(config_view(&cfg, load_state().onboarded)))
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
struct ModelsRequest {
    provider: String,
    api_key: Option<String>,
}

async fn fetch_models(Json(req): Json<ModelsRequest>) -> ApiResult<Json<serde_json::Value>> {
    let cfg = load_global()?;
    let models = fetch_provider_models(&cfg, &req.provider, req.api_key.as_deref())
        .await
        .map_err(ApiError::upstream)?;
    Ok(Json(json!({ "provider": req.provider, "models": models })))
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
struct TestRequest {
    provider: String,
    model: Option<String>,
    api_key: Option<String>,
}

async fn test_provider(Json(req): Json<TestRequest>) -> ApiResult<Json<serde_json::Value>> {
    let cfg = load_global()?;
    let started = Instant::now();
    let models = fetch_provider_models(&cfg, &req.provider, req.api_key.as_deref())
        .await
        .map_err(ApiError::upstream)?;
    let latency_ms = started.elapsed().as_millis() as u64;
    let model_found = req
        .model
        .as_deref()
        .filter(|m| !m.trim().is_empty())
        .map(|m| models.iter().any(|x| x.id == m || x.display == m));
    Ok(Json(json!({
        "ok": true,
        "provider": req.provider,
        "model": req.model,
        "model_found": model_found,
        "models_count": models.len(),
        "latency_ms": latency_ms,
    })))
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
struct SwitchModelRequest {
    provider: String,
    model: String,
    /// Optional quick-model name to create/update alongside the switch.
    quick_model: Option<String>,
}

async fn switch_model(Json(req): Json<SwitchModelRequest>) -> ApiResult<Json<ConfigView>> {
    let provider = req.provider.trim().to_string();
    let model = req.model.trim().to_string();
    if provider.is_empty() || model.is_empty() {
        return Err(ApiError::invalid_field("provider and model are required"));
    }
    let mut upd = ConfigUpdate {
        provider: Some(provider.clone()),
        model: Some(model.clone()),
        ..Default::default()
    };
    if let Some(name) = req.quick_model.map(|s| s.trim().to_string())
        && !name.is_empty()
    {
        // Existing quick models keep their pricing/context; a new name is
        // added with default (zero) costs. `apply_config_update` merges in place.
        upd.quick_models.insert(
            name,
            QuickModelInput {
                provider: provider.clone(),
                model: model.clone(),
                ..Default::default()
            },
        );
    }
    let mut cfg = load_global()?;
    apply_config_update(&mut cfg, &upd).map_err(ApiError::invalid_field)?;
    save_global(&cfg)?;
    Ok(Json(config_view(&cfg, load_state().onboarded)))
}

#[derive(Debug, Deserialize, Default)]
#[serde(default)]
struct QuickModelRequest {
    name: String,
    #[serde(flatten)]
    model: QuickModelInput,
}

async fn upsert_quick_model(Json(req): Json<QuickModelRequest>) -> ApiResult<Json<ConfigView>> {
    let mut upd = ConfigUpdate::default();
    upd.quick_models.insert(req.name, req.model);
    let mut cfg = load_global()?;
    apply_config_update(&mut cfg, &upd).map_err(ApiError::invalid_field)?;
    save_global(&cfg)?;
    Ok(Json(config_view(&cfg, load_state().onboarded)))
}

async fn delete_quick_model(Path(name): Path<String>) -> ApiResult<Json<ConfigView>> {
    let mut upd = ConfigUpdate::default();
    upd.remove_quick_models.push(name);
    let mut cfg = load_global()?;
    apply_config_update(&mut cfg, &upd).map_err(ApiError::invalid_field)?;
    save_global(&cfg)?;
    Ok(Json(config_view(&cfg, load_state().onboarded)))
}

async fn get_onboarding() -> ApiResult<Json<UiState>> {
    Ok(Json(load_state()))
}

async fn complete_onboarding() -> ApiResult<Json<UiState>> {
    let state = UiState { onboarded: true };
    save_state(&state).map_err(|e| ApiError::internal(format!("failed to save UI state: {e}")))?;
    Ok(Json(state))
}

async fn reset_onboarding() -> ApiResult<Json<UiState>> {
    let state = UiState { onboarded: false };
    save_state(&state).map_err(|e| ApiError::internal(format!("failed to save UI state: {e}")))?;
    Ok(Json(state))
}

fn router(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/api/health", get(health))
        .route("/api/config", get(get_config).put(put_config))
        .route("/api/providers/models", post(fetch_models))
        .route("/api/providers/test", post(test_provider))
        .route("/api/switch-model", post(switch_model))
        .route("/api/quick-models", post(upsert_quick_model))
        .route("/api/quick-models/{name}", delete(delete_quick_model))
        .route("/api/onboarding", get(get_onboarding))
        .route("/api/onboarding/complete", post(complete_onboarding))
        .route("/api/onboarding/reset", post(reset_onboarding))
        .route("/healthz", get(healthz))
        .route("/readyz", get(readyz))
        .route("/themes", get(themes))
        .route("/openapi.json", get(openapi_json))
        .route("/llms.txt", get(llms_txt))
        .route("/.well-known/agent.json", get(agent_card))
        .route("/assets/{*path}", get(static_asset))
        .route("/", get(index))
        .fallback(fallback)
        .method_not_allowed_fallback(method_not_allowed)
        .layer(middleware::from_fn_with_state(state.clone(), guard))
        .with_state(state)
}

/// Parse the bind host into an IP address. `localhost` maps to 127.0.0.1.
pub fn resolve_host(host: &str) -> anyhow::Result<(IpAddr, bool)> {
    let host = host.trim();
    let host = if host.is_empty() { DEFAULT_HOST } else { host };
    if host.eq_ignore_ascii_case("localhost") {
        return Ok((IpAddr::from([127, 0, 0, 1]), true));
    }
    let ip: IpAddr = host.parse().map_err(|_| {
        anyhow::anyhow!("invalid lilyco-ui host '{host}' (use an IP address or localhost)")
    })?;
    Ok((ip, ip.is_loopback()))
}

/// Start the lilyco-ui server on the given listener and serve until stopped.
pub async fn serve_listener(
    listener: tokio::net::TcpListener,
    token: Option<String>,
    loopback: bool,
) -> anyhow::Result<()> {
    let state = Arc::new(AppState { token, loopback });
    axum::serve(listener, router(state)).await?;
    Ok(())
}

/// Entry point for `zerostack --lilyco-ui`.
pub async fn serve(cli: &Cli) -> anyhow::Result<()> {
    let host = cli
        .lilyco_ui_host
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_HOST.to_string());
    let port = cli
        .lilyco_ui_port
        .filter(|p| *p != 0)
        .unwrap_or(DEFAULT_PORT);
    let (ip, loopback) = resolve_host(&host)?;
    let token = cli.lilyco_ui_token.clone().filter(|s| !s.trim().is_empty());
    if !loopback && token.is_none() {
        anyhow::bail!(
            "refusing to bind non-loopback host '{host}' without a token: pass --lilyco-ui-token or set LILYCO_UI_TOKEN"
        );
    }
    let listener = tokio::net::TcpListener::bind(SocketAddr::new(ip, port)).await?;
    let local = listener.local_addr()?;
    println!("lilyco-ui  http://{local}/");
    println!("config     {}", config::config_file_path().display());
    println!(
        "fork       lilyco / zerostack {} (lilyco-ui {})",
        env!("CARGO_PKG_VERSION"),
        LILYCO_UI_VERSION
    );
    if let Some(t) = &token {
        println!("token      {t}   (use ?token=... or X-Lilyco-Token header)");
    }
    println!("press Ctrl+C to stop");
    serve_listener(listener, token, loopback).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mask_key_hides_secret() {
        assert_eq!(mask_key(""), "");
        assert_eq!(mask_key("short"), "****");
        assert_eq!(mask_key("oc_sk_1234567890abcdef"), "oc_s****");
    }

    #[test]
    fn apply_update_sets_and_removes() {
        let mut cfg = Config::default();
        let mut upd = ConfigUpdate {
            provider: Some("opencode-go".into()),
            model: Some("deepseek-v4.1-flash".into()),
            max_tokens: Some(8192),
            ..Default::default()
        };
        upd.api_keys
            .insert("opencode-go".into(), "oc_sk_test".into());
        upd.quick_models.insert(
            "deepseek".into(),
            QuickModelInput {
                provider: "opencode-go".into(),
                model: "deepseek-v4.1-flash".into(),
                context_window: Some(1_000_000),
                ..Default::default()
            },
        );
        apply_config_update(&mut cfg, &upd).unwrap();
        assert_eq!(cfg.provider.as_deref(), Some("opencode-go"));
        assert_eq!(
            cfg.api_keys
                .as_ref()
                .unwrap()
                .get("opencode-go")
                .map(String::as_str),
            Some("oc_sk_test")
        );
        assert_eq!(
            cfg.quick_models.as_ref().unwrap()["deepseek"].context_window,
            Some(1_000_000)
        );

        let mut remove = ConfigUpdate::default();
        remove.remove_api_keys.push("opencode-go".into());
        remove.remove_quick_models.push("deepseek".into());
        apply_config_update(&mut cfg, &remove).unwrap();
        assert!(cfg.api_keys.as_ref().unwrap().is_empty());
        assert!(cfg.quick_models.as_ref().unwrap().is_empty());
    }

    #[test]
    fn apply_update_rejects_invalid() {
        let mut cfg = Config::default();
        let upd = ConfigUpdate {
            provider: Some("nope".into()),
            ..Default::default()
        };
        assert!(apply_config_update(&mut cfg, &upd).is_err());

        let upd = ConfigUpdate {
            temperature: Some(3.0),
            ..Default::default()
        };
        assert!(apply_config_update(&mut cfg, &upd).is_err());
        // cfg unchanged on error
        assert!(cfg.provider.is_none());
    }

    #[test]
    fn custom_provider_validated_before_use() {
        let mut cfg = Config::default();
        let mut upd = ConfigUpdate::default();
        upd.custom_providers.insert(
            "lan".into(),
            CustomProviderInput {
                provider_type: "openai".into(),
                base_url: "ftp://bad".into(),
                ..Default::default()
            },
        );
        assert!(apply_config_update(&mut cfg, &upd).is_err());

        let mut upd = ConfigUpdate::default();
        upd.custom_providers.insert(
            "lan".into(),
            CustomProviderInput {
                provider_type: "openai".into(),
                base_url: "http://192.168.1.5:8000/v1".into(),
                model: Some("qwen".into()),
                ..Default::default()
            },
        );
        upd.provider = Some("lan".into());
        upd.model = Some("qwen".into());
        apply_config_update(&mut cfg, &upd).unwrap();
        assert!(cfg.custom_providers.as_ref().unwrap().contains_key("lan"));
    }

    #[test]
    fn state_roundtrip() {
        let dir = std::env::temp_dir().join(format!("lilyco-ui-state-test-{}", std::process::id()));
        let path = dir.join("state.json");
        let _ = std::fs::remove_dir_all(&dir);
        assert_eq!(load_state_from(&path), UiState::default());
        save_state_to(&path, &UiState { onboarded: true }).unwrap();
        assert!(load_state_from(&path).onboarded);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolve_host_loopback() {
        assert!(resolve_host("127.0.0.1").unwrap().1);
        assert!(resolve_host("localhost").unwrap().1);
        let (ip, lb) = resolve_host("0.0.0.0").unwrap();
        assert!(!lb);
        assert_eq!(ip.to_string(), "0.0.0.0");
        assert!(resolve_host("not-a-host").is_err());
    }

    async fn body_json(resp: Response) -> serde_json::Value {
        let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn api_error_envelope_matches_convention() {
        let err = ApiError::invalid_field("temperature must be between 0 and 2");
        assert_eq!(err.status, StatusCode::UNPROCESSABLE_ENTITY);
        assert_eq!(err.code, "invalid_field");
        assert_eq!(err.field.as_deref(), Some("temperature"));
        let body = body_json(err.into_response()).await;
        assert_eq!(body["code"], "invalid_field");
        assert_eq!(body["message"], "temperature must be between 0 and 2");
        assert_eq!(body["field"], "temperature");

        let plain = body_json(ApiError::not_found("not found").into_response()).await;
        assert_eq!(plain["code"], "not_found");
        assert!(plain["field"].is_null());

        let storage = body_json(ApiError::internal("disk full").into_response()).await;
        assert_eq!(storage["code"], "storage_failure");
    }

    #[test]
    fn openapi_doc_describes_contract_and_self_description() {
        let doc = openapi_doc();
        assert_eq!(doc["openapi"], "3.1.0");
        let paths = doc["paths"].as_object().unwrap();
        for p in [
            "/healthz",
            "/readyz",
            "/openapi.json",
            "/themes",
            "/llms.txt",
            "/.well-known/agent.json",
            "/api/config",
            "/api/providers/models",
            "/api/switch-model",
        ] {
            assert!(paths.contains_key(p), "openapi missing path {p}");
        }
        let schema = &doc["components"]["schemas"]["Error"];
        for field in ["code", "message", "field"] {
            assert!(
                schema["properties"].get(field).is_some(),
                "Error missing {field}"
            );
        }
    }

    #[tokio::test]
    async fn self_description_texts_mention_core_endpoints() {
        let bytes = axum::body::to_bytes(llms_txt().await.into_body(), usize::MAX)
            .await
            .unwrap();
        let text = String::from_utf8(bytes.to_vec()).unwrap();
        assert!(text.contains("/api/config"));
        assert!(text.contains("/openapi.json"));
        assert!(text.contains(LILYCO_UI_VERSION));
        let card = agent_card().await.0;
        assert_eq!(card["name"], "lilyco-ui");
        assert!(card["capabilities"].is_array());
    }
}
