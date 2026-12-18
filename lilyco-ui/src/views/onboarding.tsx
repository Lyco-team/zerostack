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
import { useI18n } from "@/lib/i18n";
import { ModelBrowser } from "@/components/model-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type T = (key: string, vars?: Record<string, string | number>) => string;

interface ProviderHint {
  label: string;
  keyUrl?: string;
  placeholder?: string;
  keyOptional?: boolean;
  note?: string;
}

function hintFor(p: ProviderView, t: T): ProviderHint {
  switch (p.name) {
    case "openrouter":
      return {
        label: "OpenRouter",
        keyUrl: "https://openrouter.ai/keys",
        placeholder: "sk-or-v1-...",
        note: t("hint.openrouter.note"),
      };
    case "openai":
      return { label: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", placeholder: "sk-..." };
    case "anthropic":
      return {
        label: "Anthropic",
        keyUrl: "https://console.anthropic.com/settings/keys",
        placeholder: "sk-ant-...",
      };
    case "gemini":
      return { label: "Google Gemini", keyUrl: "https://aistudio.google.com/apikey", placeholder: "AIza..." };
    case "ollama":
      return {
        label: t("hint.ollama.label"),
        keyOptional: true,
        placeholder: t("hint.ollama.placeholder"),
        note: t("hint.ollama.note"),
      };
    case "opencode-zen":
      return {
        label: t("hint.zen.label"),
        keyUrl: "https://opencode.ai/auth",
        placeholder: "oc_sk_...",
        keyOptional: true,
        note: t("hint.zen.note"),
      };
    case "opencode-go":
      return {
        label: t("hint.opencodeGo.label"),
        keyUrl: "https://opencode.ai/auth",
        placeholder: "oc_sk_...",
        note: t("hint.opencodeGo.note"),
      };
    default:
      return {
        label: p.name,
        placeholder: p.env_var
          ? t("hint.custom.placeholder", { var: p.env_var })
          : t("hint.custom.placeholderNoEnv"),
        keyOptional: !p.env_var,
      };
  }
}

function quickNameFrom(model: string): string {
  return model
    .replace(/^.*\//, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const STEP_COUNT = 5;

export interface OnboardingProps {
  config: ConfigView;
  onConfigChange: (cfg: ConfigView) => void;
  onSkip: () => void;
}

export function Onboarding({ config, onConfigChange, onSkip }: OnboardingProps) {
  const { t } = useI18n();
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
  const hint = provider ? hintFor(provider, t) : undefined;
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
      toast.success(
        t("ob.toast.connOk", { count: res.models_count, ms: res.latency_ms }),
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setTestResult(null);
      toast.error(t("ob.toast.connFail"), { description: msg });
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
      toast.success(t("ob.toast.saved"));
    } catch (e) {
      toast.error(t("ob.toast.saveFail"), { description: e instanceof Error ? e.message : String(e) });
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
      toast.error(t("ob.toast.skipFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSkipping(false);
    }
  }

  const stepName = t(`ob.steps.${step}`);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:py-10">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border bg-[#141221] px-5 py-7 sm:px-8">
        <MoonlightBeams />
        <div className="relative z-10 flex flex-col gap-2">
          <Badge variant="outline" className="w-fit border-white/20 bg-black/30 text-white/90">
            <Sparkles aria-hidden="true" className="size-3" /> Lilyco × zerostack
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {t("ob.title")}
          </h1>
          <p className="max-w-xl text-sm text-white/70">
            {t("ob.subtitleA")}
            <code className="rounded bg-black/40 px-1.5 py-0.5 text-xs">{config.config_path}</code>
            {t("ob.subtitleB")}
          </p>
        </div>
      </div>

      {/* Stepper */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {t("ob.step", { current: step + 1, total: STEP_COUNT, name: stepName })}
          </span>
          <button
            type="button"
            onClick={() => void handleSkip()}
            disabled={skipping}
            className="min-h-9 px-2 text-xs underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
          >
            {skipping ? t("ob.skipping") : t("ob.skip")}
          </button>
        </div>
        <Progress
          value={((step + 1) / STEP_COUNT) * 100}
          aria-label={t("ob.step", { current: step + 1, total: STEP_COUNT, name: stepName })}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t(`ob.title.${step}`)}</CardTitle>
          <CardDescription>{t(`ob.desc.${step}`)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { icon: KeyRound, title: t("ob.f1.title"), text: t("ob.f1.text") },
                { icon: PlugZap, title: t("ob.f2.title"), text: t("ob.f2.text") },
                { icon: ShieldCheck, title: t("ob.f3.title"), text: t("ob.f3.text") },
              ].map((f) => (
                <div key={f.title} className="rounded-lg border bg-background/40 p-4">
                  <f.icon aria-hidden="true" className="mb-2 size-5 text-primary" />
                  <div className="text-sm font-medium">{f.title}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{f.text}</div>
                </div>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("ob.title.1")}>
              {providers.map((p) => {
                const h = hintFor(p, t);
                const active = providerName === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setProviderName(p.name);
                      setModel(p.default_model ?? "");
                      setQuickName("");
                      setTestResult(null);
                      if (p.name !== providerName) setKeyInput("");
                    }}
                    className={cn(
                      "flex min-h-16 flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                      active && "border-primary bg-accent/60",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-medium">{h.label}</span>
                      {p.builtin ? (
                        <Badge variant="secondary">{t("ob.builtin")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("ob.custom")}</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono">{p.name}</span>
                      {p.key_set ? (
                        <Badge variant="success">
                          {t("ob.keySaved", { masked: p.key_masked ?? "" })}
                        </Badge>
                      ) : p.env_set ? (
                        <Badge variant="success">{t("ob.keyEnv", { var: p.env_var })}</Badge>
                      ) : h.keyOptional ? (
                        <Badge variant="secondary">{t("ob.noKey")}</Badge>
                      ) : (
                        <Badge variant="warning">{t("ob.keyMissing")}</Badge>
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
                {provider.key_set && (
                  <Badge variant="success">
                    {t("ob.keySaved", { masked: provider.key_masked ?? "" })}
                  </Badge>
                )}
                {provider.env_set && (
                  <Badge variant="success">{t("ob.keyEnv", { var: provider.env_var })}</Badge>
                )}
              </div>
              {hint.note && <p className="text-sm text-muted-foreground">{hint.note}</p>}
              <div className="flex flex-col gap-2">
                <Label htmlFor="onb-key">{t("common.apiKey")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="onb-key"
                    type={showKey ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={
                      provider.key_set
                        ? t("ob.keyPlaceholderKeep")
                        : (hint.placeholder ?? t("ob.keyPlaceholderEnter"))
                    }
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={showKey ? t("ob.hideKey") : t("ob.showKey")}
                    aria-pressed={showKey}
                    onClick={() => setShowKey((v) => !v)}
                  >
                    {showKey ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {hint.keyUrl && (
                    <a
                      href={hint.keyUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      {t("ob.getKey", { label: hint.label })} <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                  )}
                  {provider.env_var && (
                    <span>{t("ob.envHint", { var: provider.env_var })}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 3 && provider && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">{t("ob.provider")}</span>
                <Badge variant="outline" className="font-mono">
                  {provider.name}
                </Badge>
                {effectiveKey && <Badge variant="secondary">{t("ob.keyJustEntered")}</Badge>}
              </div>
              <ModelBrowser
                provider={provider.name}
                apiKey={effectiveKey}
                selected={chosenModel}
                onSelect={(m) => void handleSelectModel(m)}
                autoFetch
              />
              <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
                <Label htmlFor="onb-manual">{t("ob.manualLabel")}</Label>
                <Input
                  id="onb-manual"
                  value={manualModel}
                  onChange={(e) => {
                    setManualModel(e.target.value);
                    if (e.target.value) setModel("");
                  }}
                  placeholder={t("ob.manualPlaceholder")}
                  className="font-mono"
                  aria-describedby="onb-manual-hint"
                />
                <p id="onb-manual-hint" className="text-xs text-muted-foreground">
                  {t("ob.manualHint")}
                </p>
              </div>
              {chosenModel && (
                <Alert variant="success" role="status">
                  <CheckCircle2 aria-hidden="true" />
                  <AlertTitle>{t("ob.selectedModel")}</AlertTitle>
                  <AlertDescription className="font-mono break-all">{chosenModel}</AlertDescription>
                </Alert>
              )}
            </div>
          )}

          {step === 4 && provider && (
            <div className="flex flex-col gap-4">
              <dl className="grid gap-2 rounded-lg border bg-background/40 p-4 text-sm sm:grid-cols-[120px_1fr]">
                <dt className="text-muted-foreground">{t("ob.sumProvider")}</dt>
                <dd className="font-mono break-all">{provider.name}</dd>
                <dt className="text-muted-foreground">{t("ob.sumModel")}</dt>
                <dd className="font-mono break-all">{chosenModel}</dd>
                <dt className="text-muted-foreground">{t("ob.sumKey")}</dt>
                <dd>
                  {effectiveKey
                    ? t("ob.sumNewKey")
                    : provider.key_set
                      ? t("ob.sumKeepKey", { masked: provider.key_masked ?? "" })
                      : provider.env_set
                        ? t("ob.sumEnvKey", { var: provider.env_var })
                        : hint?.keyOptional
                          ? t("ob.sumNoKey")
                          : t("ob.sumMissingKey")}
                </dd>
              </dl>
              <div className="flex flex-col gap-2">
                <Label htmlFor="onb-quick">{t("ob.quickLabel")}</Label>
                <Input
                  id="onb-quick"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder={t("ob.quickPlaceholder")}
                  className="font-mono"
                  aria-describedby="onb-quick-hint"
                />
                <p id="onb-quick-hint" className="text-xs text-muted-foreground">
                  {t("ob.quickHint")}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleTest()}
                  disabled={testing || !chosenModel}
                  aria-busy={testing}
                >
                  {testing ? (
                    <Loader2 aria-hidden="true" className="animate-spin" />
                  ) : (
                    <PlugZap aria-hidden="true" />
                  )}
                  {testing ? t("ob.testing") : t("ob.test")}
                </Button>
                <span role="status" aria-live="polite" className="text-xs text-emerald-300">
                  {testResult && (
                    <>
                      {t("ob.testPassed", {
                        count: testResult.models_count,
                        ms: testResult.latency_ms,
                      })}
                      {testResult.model_found === false && t("ob.testMissing")}
                    </>
                  )}
                </span>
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
          <ArrowLeft aria-hidden="true" /> {t("common.back")}
        </Button>
        {step < STEP_COUNT - 1 ? (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext} className="min-h-11">
            {t("common.next")} <ArrowRight aria-hidden="true" />
          </Button>
        ) : (
          <Button
            onClick={() => void handleFinish()}
            disabled={saving || !provider || !chosenModel}
            className="min-h-11"
            aria-busy={saving}
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : (
              <CheckCircle2 aria-hidden="true" />
            )}
            {saving ? t("ob.saving") : t("ob.finish")}
          </Button>
        )}
      </div>
    </div>
  );
}
