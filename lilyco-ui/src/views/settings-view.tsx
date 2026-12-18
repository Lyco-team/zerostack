import { useEffect, useState } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
import { LOCALES, useI18n, type LanguageMode } from "@/lib/i18n";
import { SCALE_MAX, SCALE_MIN, SCALE_STEP, usePreferences, type ThemeMode } from "@/lib/preferences";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface SettingsViewProps {
  config: ConfigView;
  onConfigChange: (cfg: ConfigView) => void;
}

interface FormState {
  provider: string;
  model: string;
  max_tokens: string;
  temperature: string;
  context_window: string;
  default_prompt: string;
  default_permission_mode: string;
}

function fromConfig(c: ConfigView): FormState {
  return {
    provider: c.provider ?? "",
    model: c.model ?? "",
    max_tokens: c.max_tokens != null ? String(c.max_tokens) : "",
    temperature: c.temperature != null ? String(c.temperature) : "",
    context_window: c.context_window != null ? String(c.context_window) : "",
    default_prompt: c.default_prompt ?? "",
    default_permission_mode: c.default_permission_mode ?? "",
  };
}

export function SettingsView({ config, onConfigChange }: SettingsViewProps) {
  const { t, mode: langMode, setMode: setLangMode } = useI18n();
  const { themeMode, setThemeMode, scale, setScale } = usePreferences();
  const [form, setForm] = useState<FormState>(() => fromConfig(config));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(fromConfig(config));
  }, [config]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    setSaving(true);
    try {
      const upd: Parameters<typeof api.updateConfig>[0] = {};
      if (form.provider) upd.provider = form.provider;
      if (form.model.trim()) upd.model = form.model.trim();
      if (form.max_tokens.trim()) {
        const v = Number(form.max_tokens);
        if (!Number.isFinite(v) || v <= 0) throw new Error(t("sv.errMaxTokens"));
        upd.max_tokens = Math.floor(v);
      }
      if (form.temperature.trim()) {
        const v = Number(form.temperature);
        if (!Number.isFinite(v) || v < 0 || v > 2) throw new Error(t("sv.errTemperature"));
        upd.temperature = v;
      }
      if (form.context_window.trim()) {
        const v = Number(form.context_window);
        if (!Number.isFinite(v) || v <= 0) throw new Error(t("sv.errContextWindow"));
        upd.context_window = Math.floor(v);
      }
      if (form.default_prompt.trim()) upd.default_prompt = form.default_prompt.trim();
      if (form.default_permission_mode.trim())
        upd.default_permission_mode = form.default_permission_mode.trim();
      const cfg = await api.updateConfig(upd);
      onConfigChange(cfg);
      toast.success(t("sv.toast.saved"));
    } catch (e) {
      toast.error(t("sv.toast.saveFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold">{t("sv.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("sv.subtitle")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("sv.modelCardTitle")}</CardTitle>
          <CardDescription>{t("sv.modelCardDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="st-provider">{t("sv.provider")}</Label>
            <Select value={form.provider} onValueChange={(v) => set("provider", v)}>
              <SelectTrigger id="st-provider" className="w-full">
                <SelectValue placeholder={t("sv.providerPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {config.providers.map((p) => (
                  <SelectItem key={p.name} value={p.name}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-model">{t("sv.model")}</Label>
            <Input
              id="st-model"
              className="font-mono"
              value={form.model}
              onChange={(e) => set("model", e.target.value)}
              placeholder={t("sv.modelPlaceholder")}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-max">{t("sv.maxTokens")}</Label>
            <Input
              id="st-max"
              type="number"
              min={1}
              value={form.max_tokens}
              aria-describedby="st-max-hint"
              onChange={(e) => set("max_tokens", e.target.value)}
              placeholder="16384"
            />
            <p id="st-max-hint" className="field-hint text-xs text-muted-foreground">
              {t("sv.fieldRangeHint", { range: t("sv.rangeGte", { min: 1 }) })}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-temp">{t("sv.temp")}</Label>
            <Input
              id="st-temp"
              type="number"
              step="0.1"
              min={0}
              max={2}
              value={form.temperature}
              aria-describedby="st-temp-hint"
              onChange={(e) => set("temperature", e.target.value)}
              placeholder={t("sv.tempPlaceholder")}
            />
            <p id="st-temp-hint" className="field-hint text-xs text-muted-foreground">
              {t("sv.fieldRangeHint", { range: t("sv.rangeBetween", { min: 0, max: 2 }) })}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-ctx">{t("sv.ctx")}</Label>
            <Input
              id="st-ctx"
              type="number"
              min={1}
              value={form.context_window}
              aria-describedby="st-ctx-hint"
              onChange={(e) => set("context_window", e.target.value)}
              placeholder={t("sv.ctxPlaceholder")}
            />
            <p id="st-ctx-hint" className="field-hint text-xs text-muted-foreground">
              {t("sv.fieldRangeHint", { range: t("sv.rangeGte", { min: 1 }) })}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("sv.promptCardTitle")}</CardTitle>
          <CardDescription>{t("sv.promptCardDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="st-prompt">{t("sv.defaultPrompt")}</Label>
            <Input
              id="st-prompt"
              className="font-mono"
              value={form.default_prompt}
              onChange={(e) => set("default_prompt", e.target.value)}
              placeholder="code"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-perm">{t("sv.permMode")}</Label>
            <Select
              value={form.default_permission_mode}
              onValueChange={(v) => set("default_permission_mode", v)}
            >
              <SelectTrigger id="st-perm" className="w-full">
                <SelectValue placeholder="standard" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">standard</SelectItem>
                <SelectItem value="restrictive">restrictive</SelectItem>
                <SelectItem value="readonly">readonly</SelectItem>
                <SelectItem value="accept-all">accept-all</SelectItem>
                <SelectItem value="yolo">yolo</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("sv.a11yTitle")}</CardTitle>
          <CardDescription>{t("sv.a11yDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="st-theme">{t("app.theme")}</Label>
            <Select value={themeMode} onValueChange={(v) => setThemeMode(v as ThemeMode)}>
              <SelectTrigger id="st-theme" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">{t("app.themeSystem")}</SelectItem>
                <SelectItem value="dark">{t("app.themeDark")}</SelectItem>
                <SelectItem value="light">{t("app.themeLight")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-lang">{t("app.languageLabel")}</Label>
            <Select value={langMode} onValueChange={(v) => setLangMode(v as LanguageMode)}>
              <SelectTrigger id="st-lang" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="system">{t("app.langSystem")}</SelectItem>
                {LOCALES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="st-scale">{t("sv.fontScale")}</Label>
            <div id="st-scale" className="flex flex-wrap items-center gap-2" role="group" aria-label={t("sv.fontScale")}>
              <Button
                variant="outline"
                className="min-h-10 min-w-10"
                disabled={scale <= SCALE_MIN}
                aria-label={t("app.fontScaleDown")}
                onClick={() => setScale(scale - SCALE_STEP)}
              >
                −
              </Button>
              <span className="min-w-14 text-center text-sm font-medium tabular-nums" aria-live="polite">
                {scale}%
              </span>
              <Button
                variant="outline"
                className="min-h-10 min-w-10"
                disabled={scale >= SCALE_MAX}
                aria-label={t("app.fontScaleUp")}
                onClick={() => setScale(scale + SCALE_STEP)}
              >
                +
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-10"
                aria-label={t("app.fontScaleReset")}
                onClick={() => setScale(100)}
              >
                {t("app.fontScaleResetShort")}
              </Button>
            </div>
            <p id="st-scale-hint" className="field-hint text-xs text-muted-foreground">
              {t("sv.fontScaleHint")} {t("sv.fieldRangeHint", { range: t("sv.rangeBetween", { min: SCALE_MIN, max: SCALE_MAX }) })}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={saving} className="min-h-11" aria-busy={saving}>
          {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}{" "}
          {t("sv.save")}
        </Button>
        <Button
          variant="outline"
          onClick={() => setForm(fromConfig(config))}
          disabled={saving}
          className="min-h-11"
        >
          <RotateCcw aria-hidden="true" /> {t("sv.reset")}
        </Button>
      </div>
    </div>
  );
}
