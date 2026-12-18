import { useMemo, useState } from "react";
import { MoonlightBeams } from "@lyco-team/lilyco-ui/moonlight";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView, ModelView, ProviderView, TestResult } from "@/lib/types";
import { ModelBrowser } from "@/components/model-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface ProviderHint {
  label: string;
  keyUrl?: string;
  placeholder?: string;
  keyOptional?: boolean;
  note?: string;
}

const PROVIDER_HINTS: Record<string, ProviderHint> = {
  openrouter: {
    label: "OpenRouter",
    keyUrl: "https://openrouter.ai/keys",
    placeholder: "sk-or-v1-...",
    note: "一个 Key 访问数百个模型，适合快速开始。",
  },
  openai: {
    label: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-...",
  },
  anthropic: {
    label: "Anthropic",
    keyUrl: "https://console.anthropic.com/settings/keys",
    placeholder: "sk-ant-...",
  },
  gemini: {
    label: "Google Gemini",
    keyUrl: "https://aistudio.google.com/apikey",
    placeholder: "AIza...",
  },
  ollama: {
    label: "Ollama（本地）",
    keyOptional: true,
    placeholder: "本地服务通常不需要 Key",
    note: "本地运行的 Ollama 服务不需要 API Key。",
  },
  "opencode-zen": {
    label: "OpenCode Zen",
    keyUrl: "https://opencode.ai/auth",
    placeholder: "oc_sk_...",
    keyOptional: true,
    note: "不填 Key 也可以使用免费模型。",
  },
  "opencode-go": {
    label: "OpenCode Go",
    keyUrl: "https://opencode.ai/auth",
    placeholder: "oc_sk_...",
    note: "OpenCode Go 订阅的 Key，覆盖 DeepSeek / Kimi / Qwen 等模型。",
  },
};

function hintFor(p: ProviderView): ProviderHint {
  return (
    PROVIDER_HINTS[p.name] ?? {
      label: p.name,
      placeholder: p.env_var ? `或通过环境变量 ${p.env_var}` : "可留空",
      keyOptional: !p.env_var,
    }
  );
}

function quickNameFrom(model: string): string {
  return model
    .replace(/^.*\//, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const STEPS = ["欢迎", "供应商", "密钥", "模型", "完成"] as const;

export interface OnboardingProps {
  config: ConfigView;
  onConfigChange: (cfg: ConfigView) => void;
  onSkip: () => void;
}

export function Onboarding({ config, onConfigChange, onSkip }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [providerName, setProviderName] = useState<string>(config.provider ?? "");
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState<string>(config.model ?? "");
  const [manualModel, setManualModel] = useState("");
  const [quickName, setQuickName] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);

  const providers = config.providers;
  const provider = useMemo(
    () => providers.find((p) => p.name === providerName),
    [providers, providerName],
  );
  const hint = provider ? hintFor(provider) : undefined;
  const effectiveKey = keyInput.trim() ? keyInput.trim() : undefined;
  const chosenModel = model.trim() || manualModel.trim();

  const canNext = (() => {
    if (step === 1) return !!provider;
    if (step === 2) {
      if (!provider) return false;
      const hasStored = provider.key_set || provider.env_set;
      if (hint?.keyOptional || hasStored) return true;
      return keyInput.trim().length > 0;
    }
    if (step === 3) return chosenModel.length > 0;
    return true;
  })();

  async function handleSelectModel(m: ModelView) {
    setModel(m.id);
    setManualModel("");
    if (!quickName) setQuickName(quickNameFrom(m.id));
  }

  async function handleTest() {
    if (!provider) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testProvider(provider.name, chosenModel, effectiveKey || undefined);
      setTestResult(res);
      toast.success(`连接成功，获取到 ${res.models_count} 个模型（${res.latency_ms} ms）`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setTestResult(null);
      toast.error("连接测试失败", { description: msg });
    } finally {
      setTesting(false);
    }
  }

  async function handleFinish() {
    if (!provider || !chosenModel) return;
    setSaving(true);
    try {
      const upd = {
        provider: provider.name,
        model: chosenModel,
        ...(effectiveKey ? { api_keys: { [provider.name]: effectiveKey } } : {}),
        ...(quickName.trim()
          ? { quick_models: { [quickName.trim()]: { provider: provider.name, model: chosenModel } } }
          : {}),
      };
      const cfg = await api.updateConfig(upd);
      await api.completeOnboarding();
      onConfigChange({ ...cfg, onboarded: true });
      toast.success("配置已保存，引导完成");
    } catch (e) {
      toast.error("保存失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  async function handleSkip() {
    setSkipping(true);
    try {
      await api.completeOnboarding();
      onSkip();
    } catch (e) {
      toast.error("无法跳过", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSkipping(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:py-10">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border bg-[#141221] px-5 py-7 sm:px-8">
        <MoonlightBeams />
        <div className="relative z-10 flex flex-col gap-2">
          <Badge variant="outline" className="w-fit border-white/20 bg-black/30 text-white/90">
            <Sparkles className="size-3" /> Lilyco × zerostack
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            欢迎使用 lilyco-ui
          </h1>
          <p className="max-w-xl text-sm text-white/70">
            填写模型供应商与 API Key，实时获取可用模型并切换默认模型。所有配置写入{" "}
            <code className="rounded bg-black/40 px-1.5 py-0.5 text-xs">{config.config_path}</code>
            ，密钥只保存在本机且不会回显。
          </p>
        </div>
      </div>

      {/* Stepper */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            第 {step + 1} / {STEPS.length} 步 · {STEPS[step]}
          </span>
          <button
            type="button"
            onClick={() => void handleSkip()}
            disabled={skipping}
            className="min-h-9 px-2 text-xs underline-offset-4 hover:underline disabled:opacity-50"
          >
            {skipping ? "跳过中…" : "暂时跳过，稍后配置"}
          </button>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {step === 0 && "开始之前"}
            {step === 1 && "选择模型供应商"}
            {step === 2 && "填写 API Key"}
            {step === 3 && "获取并选择模型"}
            {step === 4 && "确认并测试"}
          </CardTitle>
          <CardDescription>
            {step === 0 && "lilyco-ui 会引导你完成 zerostack 的最小可用配置，通常不到一分钟。"}
            {step === 1 && "选择你已有账号或本地运行的供应商，也可以先在「供应商」页添加自定义网关。"}
            {step === 2 && "密钥通过本机接口保存到 config.toml（0600 权限），不会在页面中回显。"}
            {step === 3 && "从供应商实时拉取模型列表，按价格和上下文窗口挑选。"}
            {step === 4 && "保存前可以先测试连接。完成后即可直接运行 zerostack。"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { icon: KeyRound, title: "配置填写", text: "供应商、API Key、快捷模型与高级参数集中管理" },
                { icon: PlugZap, title: "模型获取与切换", text: "实时拉取供应商模型列表，一键切换默认模型" },
                { icon: ShieldCheck, title: "本机安全", text: "仅监听本机回环地址，Key 以掩码形式展示" },
              ].map((f) => (
                <div key={f.title} className="rounded-lg border bg-background/40 p-4">
                  <f.icon className="mb-2 size-5 text-primary" />
                  <div className="text-sm font-medium">{f.title}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{f.text}</div>
                </div>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {providers.map((p) => {
                const h = hintFor(p);
                const active = providerName === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setProviderName(p.name);
                      setModel(p.default_model ?? "");
                      setQuickName("");
                      setTestResult(null);
                      if (p.name !== providerName) setKeyInput("");
                    }}
                    className={cn(
                      "flex min-h-16 flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      active && "border-primary bg-accent/60",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-medium">{h.label}</span>
                      {p.builtin ? (
                        <Badge variant="secondary">内置</Badge>
                      ) : (
                        <Badge variant="outline">自定义</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono">{p.name}</span>
                      {p.key_set ? (
                        <Badge variant="success">已保存 Key {p.key_masked}</Badge>
                      ) : p.env_set ? (
                        <Badge variant="success">环境变量 {p.env_var}</Badge>
                      ) : h.keyOptional ? (
                        <Badge variant="secondary">无需 Key</Badge>
                      ) : (
                        <Badge variant="warning">未配置 Key</Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {step === 2 && provider && hint && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{hint.label}</span>
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{provider.name}</code>
                {provider.key_set && <Badge variant="success">已保存 {provider.key_masked}</Badge>}
                {provider.env_set && (
                  <Badge variant="success">已通过 {provider.env_var} 设置</Badge>
                )}
              </div>
              {hint.note && <p className="text-sm text-muted-foreground">{hint.note}</p>}
              <div className="flex flex-col gap-2">
                <Label htmlFor="onb-key">API Key</Label>
                <div className="flex gap-2">
                  <Input
                    id="onb-key"
                    type={showKey ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={
                      provider.key_set
                        ? "已保存，留空则保持不变；输入新值可替换"
                        : (hint.placeholder ?? "输入 API Key")
                    }
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {hint.keyUrl && (
                    <a
                      href={hint.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                    >
                      获取 {hint.label} API Key <ExternalLink className="size-3" />
                    </a>
                  )}
                  {provider.env_var && (
                    <span>
                      也可使用环境变量 <code>{provider.env_var}</code>
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 3 && provider && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">供应商</span>
                <Badge variant="outline" className="font-mono">
                  {provider.name}
                </Badge>
                {effectiveKey && <Badge variant="secondary">使用刚填写的 Key</Badge>}
              </div>
              <ModelBrowser
                provider={provider.name}
                apiKey={effectiveKey}
                selected={chosenModel}
                onSelect={(m) => void handleSelectModel(m)}
                actionLabel="选择"
                autoFetch
              />
              <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
                <Label htmlFor="onb-manual">或手动填写模型 ID</Label>
                <Input
                  id="onb-manual"
                  value={manualModel}
                  onChange={(e) => {
                    setManualModel(e.target.value);
                    if (e.target.value) setModel("");
                  }}
                  placeholder="例如 deepseek-v4.1-flash"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  列表拉取失败时可手动输入供应商支持的模型 ID。
                </p>
              </div>
              {chosenModel && (
                <Alert variant="success">
                  <CheckCircle2 />
                  <AlertTitle>已选择模型</AlertTitle>
                  <AlertDescription className="font-mono break-all">{chosenModel}</AlertDescription>
                </Alert>
              )}
            </div>
          )}

          {step === 4 && provider && (
            <div className="flex flex-col gap-4">
              <dl className="grid gap-2 rounded-lg border bg-background/40 p-4 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-muted-foreground">供应商</dt>
                <dd className="font-mono break-all">{provider.name}</dd>
                <dt className="text-muted-foreground">默认模型</dt>
                <dd className="font-mono break-all">{chosenModel}</dd>
                <dt className="text-muted-foreground">API Key</dt>
                <dd>
                  {effectiveKey
                    ? "将保存新填写的 Key（掩码显示）"
                    : provider.key_set
                      ? `保持已保存的 Key（${provider.key_masked}）`
                      : provider.env_set
                        ? `使用环境变量 ${provider.env_var}`
                        : hint?.keyOptional
                          ? "无需 Key"
                          : "未提供"}
                </dd>
              </dl>
              <div className="flex flex-col gap-2">
                <Label htmlFor="onb-quick">同时保存为快捷模型（可选）</Label>
                <Input
                  id="onb-quick"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="例如 deepseek"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  在 zerostack 中可用 Alt+M 或 <code>--quick-model</code> 快速切换。
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleTest()}
                  disabled={testing || !chosenModel}
                >
                  {testing ? <Loader2 className="animate-spin" /> : <PlugZap />}
                  {testing ? "测试中…" : "测试连接"}
                </Button>
                {testResult && (
                  <span className="text-xs text-emerald-300">
                    通过 · {testResult.models_count} 个模型 · {testResult.latency_ms} ms
                    {testResult.model_found === false && " · 注意：列表中未找到该模型 ID"}
                  </span>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0 || saving}
          className="min-h-11"
        >
          <ArrowLeft /> 上一步
        </Button>
        {step < STEPS.length - 1 ? (
          <Button
            onClick={() => setStep((s) => s + 1)}
            disabled={!canNext}
            className="min-h-11"
          >
            下一步 <ArrowRight />
          </Button>
        ) : (
          <Button
            onClick={() => void handleFinish()}
            disabled={saving || !provider || !chosenModel}
            className="min-h-11"
          >
            {saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
            {saving ? "保存中…" : "保存并完成"}
          </Button>
        )}
      </div>
    </div>
  );
}
