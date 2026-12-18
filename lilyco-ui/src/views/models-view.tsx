import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Star, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView, ModelView } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { ModelBrowser } from "@/components/model-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ModelsViewProps {
  config: ConfigView;
  onConfigChange: (cfg: ConfigView) => void;
}

export function ModelsView({ config, onConfigChange }: ModelsViewProps) {
  const { t } = useI18n();
  const [providerName, setProviderName] = useState(config.provider ?? config.providers[0]?.name ?? "");
  const [apiKey, setApiKey] = useState("");
  const [picked, setPicked] = useState<ModelView | null>(null);
  const [quickName, setQuickName] = useState("");
  const [switching, setSwitching] = useState(false);
  const [savingQuick, setSavingQuick] = useState(false);
  const [busyQuick, setBusyQuick] = useState<string | null>(null);
  const [newQuick, setNewQuick] = useState({ name: "", provider: config.provider ?? "", model: "" });

  useEffect(() => {
    if (!providerName && config.providers.length > 0) {
      setProviderName(config.providers[0].name);
    }
  }, [providerName, config.providers]);

  const provider = config.providers.find((p) => p.name === providerName);

  async function switchTo(provider: string, model: string) {
    setSwitching(true);
    try {
      const cfg = await api.switchModel(provider, model);
      onConfigChange(cfg);
      toast.success(t("mv.toast.switched", { model }), {
        description: t("mv.toast.switchedDesc", { provider }),
      });
    } catch (e) {
      toast.error(t("mv.toast.switchFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSwitching(false);
    }
  }

  async function saveQuickFromPicked() {
    if (!picked || !providerName) return;
    const name = quickName.trim() || picked.id.replace(/^.*\//, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
    if (!name) {
      toast.error(t("mv.toast.needQuickName"));
      return;
    }
    setSavingQuick(true);
    try {
      const cfg = await api.upsertQuickModel(
        name,
        providerName,
        picked.id,
        picked.input_price ?? undefined,
        picked.output_price ?? undefined,
        picked.context_length ?? undefined,
      );
      onConfigChange(cfg);
      toast.success(t("mv.toast.quickSaved", { name }));
      setQuickName("");
    } catch (e) {
      toast.error(t("mv.toast.saveFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingQuick(false);
    }
  }

  async function addQuick() {
    const name = newQuick.name.trim();
    if (!name || !newQuick.provider || !newQuick.model.trim()) {
      toast.error(t("mv.toast.needFields"));
      return;
    }
    setBusyQuick("__add__");
    try {
      const cfg = await api.upsertQuickModel(name, newQuick.provider, newQuick.model.trim());
      onConfigChange(cfg);
      toast.success(t("mv.toast.quickAdded", { name }));
      setNewQuick({ name: "", provider: newQuick.provider, model: "" });
    } catch (e) {
      toast.error(t("mv.toast.addFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusyQuick(null);
    }
  }

  async function useQuick(name: string) {
    const q = config.quick_models.find((x) => x.name === name);
    if (!q) return;
    setBusyQuick(name);
    try {
      const cfg = await api.switchModel(q.provider, q.model);
      onConfigChange(cfg);
      toast.success(t("mv.toast.quickSwitched", { model: q.model }), {
        description: t("mv.toast.quickSwitchedDesc", { name }),
      });
    } catch (e) {
      toast.error(t("mv.toast.switchFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusyQuick(null);
    }
  }

  async function removeQuick(name: string) {
    setBusyQuick(name);
    try {
      const cfg = await api.deleteQuickModel(name);
      onConfigChange(cfg);
      toast.success(t("mv.toast.quickDeleted", { name }));
    } catch (e) {
      toast.error(t("mv.toast.deleteFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusyQuick(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-semibold">{t("mv.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("mv.subtitle")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap aria-hidden="true" className="size-4 text-primary" /> {t("mv.currentTitle")}
          </CardTitle>
          <CardDescription>
            {t("mv.currentDescA")}
            <code>provider</code>
            {t("mv.currentDescB")}
            <code>model</code>
            {t("mv.currentDescC")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline" className="font-mono">
            {config.provider ?? t("app.unset")}
          </Badge>
          <span className="text-muted-foreground">/</span>
          <Badge variant="default" className="font-mono">
            {config.model ?? t("app.unset")}
          </Badge>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("mv.fetchTitle")}</CardTitle>
          <CardDescription>{t("mv.fetchDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="mv-provider">{t("mv.provider")}</Label>
              <Select
                value={providerName}
                onValueChange={(v) => {
                  setProviderName(v);
                  setPicked(null);
                  setApiKey("");
                }}
              >
                <SelectTrigger id="mv-provider" className="w-full">
                  <SelectValue placeholder={t("mv.providerPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {config.providers.map((p) => (
                    <SelectItem key={p.name} value={p.name}>
                      {p.name}
                      {p.key_set
                        ? t("mv.suffixSaved")
                        : p.ready
                          ? t("mv.suffixReady")
                          : t("mv.suffixMissing")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="mv-key">
                {t("mv.tempKey", { extra: provider?.key_set ? t("mv.tempKeyExtraKeep") : "" })}
              </Label>
              <Input
                id="mv-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  provider?.key_masked
                    ? t("mv.tempKeyPlaceholderSaved", { masked: provider.key_masked })
                    : t("mv.tempKeyPlaceholderUnsaved")
                }
              />
            </div>
          </div>

          {providerName && (
            <ModelBrowser
              provider={providerName}
              apiKey={apiKey.trim() || undefined}
              selected={picked?.id}
              onSelect={(m) => setPicked(m)}
              autoFetch
            />
          )}

          {picked && (
            <div className="flex flex-col gap-3 rounded-lg border bg-background/40 p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm" role="status" aria-live="polite">
                <Check aria-hidden="true" className="size-4 text-emerald-400" />
                {t("mv.picked")} <span className="font-mono">{picked.id}</span>
                {providerName && (
                  <Badge variant="outline" className="font-mono">
                    {providerName}
                  </Badge>
                )}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  onClick={() => providerName && void switchTo(providerName, picked.id)}
                  disabled={switching}
                  className="min-h-11"
                  aria-busy={switching}
                >
                  {switching ? (
                    <Loader2 aria-hidden="true" className="animate-spin" />
                  ) : (
                    <Zap aria-hidden="true" />
                  )}
                  {t("mv.switchDefault")}
                </Button>
                <div className="flex flex-1 gap-2">
                  <Input
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder={t("mv.quickNamePlaceholder")}
                    aria-label={t("mv.quickNamePlaceholder")}
                    className="font-mono"
                  />
                  <Button
                    variant="outline"
                    onClick={() => void saveQuickFromPicked()}
                    disabled={savingQuick}
                    className="min-h-11"
                    aria-busy={savingQuick}
                  >
                    {savingQuick ? (
                      <Loader2 aria-hidden="true" className="animate-spin" />
                    ) : (
                      <Star aria-hidden="true" />
                    )}
                    {t("mv.saveQuick")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("mv.quickTitle")}</CardTitle>
          <CardDescription>
            {t("mv.quickDescA")}
            <code>Alt+M</code>
            {t("mv.quickDescB")}
            <code>/model</code>
            {t("mv.quickDescC")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {config.quick_models.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              {t("mv.quickEmpty")}
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {config.quick_models.map((q) => {
                const active = config.provider === q.provider && config.model === q.model;
                return (
                  <li
                    key={q.name}
                    className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-medium">{q.name}</span>
                        {active && <Badge variant="default">{t("common.current")}</Badge>}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{q.provider}</span> ·{" "}
                        <span className="font-mono">{q.model}</span>
                        {q.context_window ? ` · ${t("common.ctx", { v: q.context_window })}` : ""}
                        {(q.input_token_cost > 0 || q.output_token_cost > 0) &&
                          ` · $${q.input_token_cost}/$${q.output_token_cost}${t("mv.priceSuffix")}`}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-9"
                        disabled={active || busyQuick === q.name}
                        onClick={() => void useQuick(q.name)}
                        aria-label={`${t("mv.switch")} ${q.name}`}
                      >
                        {busyQuick === q.name ? (
                          <Loader2 aria-hidden="true" className="animate-spin" />
                        ) : (
                          <Zap aria-hidden="true" />
                        )}
                        {t("mv.switch")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-9 text-destructive hover:text-destructive"
                        disabled={busyQuick === q.name}
                        onClick={() => void removeQuick(q.name)}
                        aria-label={`${t("common.delete")} ${q.name}`}
                      >
                        <Trash2 aria-hidden="true" /> {t("common.delete")}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="rounded-lg border border-dashed p-4">
            <div className="mb-3 text-sm font-medium">{t("mv.addTitle")}</div>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
              <Input
                value={newQuick.name}
                onChange={(e) => setNewQuick({ ...newQuick, name: e.target.value })}
                placeholder={t("mv.namePlaceholder")}
                aria-label={t("mv.namePlaceholder")}
                className="font-mono"
              />
              <Select
                value={newQuick.provider}
                onValueChange={(v) => setNewQuick({ ...newQuick, provider: v })}
              >
                <SelectTrigger className="w-full" aria-label={t("mv.provider")}>
                  <SelectValue placeholder={t("mv.provider")} />
                </SelectTrigger>
                <SelectContent>
                  {config.providers.map((p) => (
                    <SelectItem key={p.name} value={p.name}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={newQuick.model}
                onChange={(e) => setNewQuick({ ...newQuick, model: e.target.value })}
                placeholder={t("mv.modelPlaceholder")}
                aria-label={t("mv.modelPlaceholder")}
                className="font-mono"
              />
              <Button
                onClick={() => void addQuick()}
                disabled={busyQuick === "__add__"}
                className="min-h-11 sm:min-h-9"
              >
                {busyQuick === "__add__" ? (
                  <Loader2 aria-hidden="true" className="animate-spin" />
                ) : (
                  <Plus aria-hidden="true" />
                )}
                {t("common.add")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
