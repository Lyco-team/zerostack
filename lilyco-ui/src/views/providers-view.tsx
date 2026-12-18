import { useState } from "react";
import {
  Check,
  Cloud,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  Server,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView, ProviderView } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { ModelBrowser } from "@/components/model-browser";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const KEY_URLS: Record<string, string> = {
  openrouter: "https://openrouter.ai/keys",
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys",
  gemini: "https://aistudio.google.com/apikey",
  "opencode-zen": "https://opencode.ai/auth",
  "opencode-go": "https://opencode.ai/auth",
};

const PROVIDER_TYPES = [
  "openai",
  "openrouter",
  "anthropic",
  "gemini",
  "ollama",
  "opencode-zen",
  "opencode-go",
];

export interface ProvidersViewProps {
  config: ConfigView;
  onConfigChange: (cfg: ConfigView) => void;
}

interface CustomDraft {
  name: string;
  provider_type: string;
  base_url: string;
  api_key_env: string;
  model: string;
  api_style: string;
  danger_accept_invalid_certs: boolean;
}

const emptyDraft: CustomDraft = {
  name: "",
  provider_type: "openai",
  base_url: "",
  api_key_env: "",
  model: "",
  api_style: "completions",
  danger_accept_invalid_certs: false,
};

export function ProvidersView({ config, onConfigChange }: ProvidersViewProps) {
  const { t } = useI18n();
  const [keyDialog, setKeyDialog] = useState<ProviderView | null>(null);
  const [keyValue, setKeyValue] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [modelsDialog, setModelsDialog] = useState<ProviderView | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState<CustomDraft>(emptyDraft);
  const [savingCustom, setSavingCustom] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function saveKey(remove = false) {
    if (!keyDialog) return;
    if (!remove && !keyValue.trim()) {
      toast.error(t("pv.toast.enterKey"));
      return;
    }
    setSavingKey(true);
    try {
      const cfg = await api.updateConfig(
        remove
          ? { remove_api_keys: [keyDialog.name] }
          : { api_keys: { [keyDialog.name]: keyValue.trim() } },
      );
      onConfigChange(cfg);
      toast.success(remove ? t("pv.toast.keyRemoved") : t("pv.toast.keySaved"));
      setKeyDialog(null);
      setKeyValue("");
    } catch (e) {
      toast.error(t("pv.toast.keyFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingKey(false);
    }
  }

  async function saveCustom() {
    if (!draft.name.trim() || !draft.base_url.trim()) {
      toast.error(t("pv.toast.needNameUrl"));
      return;
    }
    setSavingCustom(true);
    try {
      const cfg = await api.updateConfig({
        custom_providers: {
          [draft.name.trim()]: {
            provider_type: draft.provider_type,
            base_url: draft.base_url.trim(),
            api_key_env: draft.api_key_env.trim() || undefined,
            model: draft.model.trim() || undefined,
            api_style: draft.api_style,
            danger_accept_invalid_certs: draft.danger_accept_invalid_certs,
          },
        },
      });
      onConfigChange(cfg);
      toast.success(t("pv.toast.customSaved"));
      setCustomOpen(false);
      setDraft(emptyDraft);
    } catch (e) {
      toast.error(t("pv.toast.customFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingCustom(false);
    }
  }

  async function deleteCustom(name: string) {
    setDeleting(name);
    try {
      const cfg = await api.updateConfig({ remove_custom_providers: [name] });
      onConfigChange(cfg);
      toast.success(t("pv.toast.customDeleted", { name }));
    } catch (e) {
      toast.error(t("pv.toast.customDeleteFail"), {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setDeleting(null);
    }
  }

  async function switchTo(providerName: string, model: string) {
    try {
      const cfg = await api.switchModel(providerName, model);
      onConfigChange(cfg);
      toast.success(t("pv.toast.switched", { model }), {
        description: t("pv.toast.switchedDesc", { provider: providerName }),
      });
    } catch (e) {
      toast.error(t("pv.toast.switchFail"), { description: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("pv.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("pv.subtitle")}</p>
        </div>
        <Button onClick={() => setCustomOpen(true)} className="min-h-10">
          <Plus aria-hidden="true" /> {t("pv.addCustom")}
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {config.providers.map((p) => {
          const active = config.provider === p.name;
          return (
            <Card key={p.name} className={cn("min-w-0", active ? "border-primary/70" : undefined)}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {p.builtin ? (
                      <Cloud aria-hidden="true" className="size-4 text-muted-foreground" />
                    ) : (
                      <Server aria-hidden="true" className="size-4 text-muted-foreground" />
                    )}
                    <CardTitle className="min-w-0 break-all font-mono text-sm">{p.name}</CardTitle>
                    {active && <Badge variant="default">{t("pv.currentDefault")}</Badge>}
                  </div>
                  {p.builtin ? (
                    <Badge variant="secondary">{p.kind}</Badge>
                  ) : (
                    <Badge variant="outline">{p.kind}</Badge>
                  )}
                </div>
                <CardDescription className="flex flex-wrap items-center gap-2">
                  {p.key_set ? (
                    <Badge variant="success">
                      <KeyRound aria-hidden="true" className="size-3" />{" "}
                      {t("pv.key", { masked: p.key_masked ?? "" })}
                    </Badge>
                  ) : p.env_set ? (
                    <Badge variant="success">{t("ob.keyEnv", { var: p.env_var })}</Badge>
                  ) : p.ready ? (
                    <Badge variant="secondary">{t("pv.noKeyNeeded")}</Badge>
                  ) : (
                    <Badge variant="warning">{t("pv.keyMissing")}</Badge>
                  )}
                  {p.key_set && p.env_set && (
                    <Badge variant="outline">{t("pv.envAlso", { var: p.env_var })}</Badge>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
                  {p.base_url && (
                    <>
                      <dt className="text-muted-foreground">{t("pv.baseUrl")}</dt>
                      <dd className="font-mono break-all">{p.base_url}</dd>
                    </>
                  )}
                  {p.env_var && (
                    <>
                      <dt className="text-muted-foreground">{t("pv.envVar")}</dt>
                      <dd className="min-w-0 break-all font-mono">{p.env_var}</dd>
                    </>
                  )}
                  {p.default_model && (
                    <>
                      <dt className="text-muted-foreground">{t("pv.defaultModel")}</dt>
                      <dd className="font-mono break-all">{p.default_model}</dd>
                    </>
                  )}
                </dl>
                <div className="flex flex-wrap gap-2">
                  {p.builtin && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-9"
                      onClick={() => {
                        setKeyDialog(p);
                        setKeyValue("");
                      }}
                    >
                      <KeyRound aria-hidden="true" /> {p.key_set ? t("pv.changeKey") : t("pv.setKey")}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-9"
                    onClick={() => setModelsDialog(p)}
                  >
                    {t("pv.fetchModels")}
                  </Button>
                  {p.builtin && KEY_URLS[p.name] && (
                    <Button variant="ghost" size="sm" className="min-h-9" asChild>
                      <a href={KEY_URLS[p.name]} target="_blank" rel="noreferrer">
                        {t("pv.getKey")} <ExternalLink aria-hidden="true" />
                      </a>
                    </Button>
                  )}
                  {!p.builtin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-9 text-destructive hover:text-destructive"
                      disabled={deleting === p.name}
                      onClick={() => void deleteCustom(p.name)}
                    >
                      {deleting === p.name ? (
                        <Loader2 aria-hidden="true" className="animate-spin" />
                      ) : (
                        <Trash2 aria-hidden="true" />
                      )}
                      {t("common.delete")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* API key dialog */}
      <Dialog open={!!keyDialog} onOpenChange={(o) => !o && setKeyDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pv.keyDialogTitle", { name: keyDialog?.name ?? "" })}</DialogTitle>
            <DialogDescription>{t("pv.keyDialogDesc")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="prov-key">{t("pv.newKeyLabel")}</Label>
            <Input
              id="prov-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keyValue}
              onChange={(e) => setKeyValue(e.target.value)}
              placeholder={
                keyDialog?.key_set
                  ? t("pv.currentMasked", { masked: keyDialog.key_masked ?? "" })
                  : t("ob.keyPlaceholderEnter")
              }
            />
          </div>
          <DialogFooter>
            {keyDialog?.key_set && (
              <Button
                variant="destructive"
                onClick={() => void saveKey(true)}
                disabled={savingKey}
                className="min-h-11"
              >
                {t("pv.removeSavedKey")}
              </Button>
            )}
            <Button onClick={() => void saveKey(false)} disabled={savingKey} className="min-h-11">
              {savingKey && <Loader2 aria-hidden="true" className="animate-spin" />} {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Models dialog */}
      <Dialog open={!!modelsDialog} onOpenChange={(o) => !o && setModelsDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {modelsDialog ? t("pv.modelsDialogTitle", { name: modelsDialog.name }) : ""}
            </DialogTitle>
            <DialogDescription>{t("pv.modelsDialogDesc")}</DialogDescription>
          </DialogHeader>
          {modelsDialog && (
            <ModelBrowser
              provider={modelsDialog.name}
              selected={config.provider === modelsDialog.name ? (config.model ?? undefined) : undefined}
              actionLabel={t("pv.setCurrent")}
              onSelect={(m) => {
                if (modelsDialog) void switchTo(modelsDialog.name, m.id);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Custom provider dialog */}
      <Dialog open={customOpen} onOpenChange={setCustomOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("pv.customTitle")}</DialogTitle>
            <DialogDescription>{t("pv.customDesc")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cp-name">{t("pv.customName")}</Label>
              <Input
                id="cp-name"
                className="font-mono"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder={t("pv.customNamePlaceholder")}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cp-type">{t("pv.customType")}</Label>
                <Select
                  value={draft.provider_type}
                  onValueChange={(v) => setDraft({ ...draft, provider_type: v })}
                >
                  <SelectTrigger id="cp-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDER_TYPES.map((ty) => (
                      <SelectItem key={ty} value={ty}>
                        {ty}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cp-style">{t("pv.customStyle")}</Label>
                <Select
                  value={draft.api_style}
                  onValueChange={(v) => setDraft({ ...draft, api_style: v })}
                >
                  <SelectTrigger id="cp-style" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="completions">{t("pv.customStyleCompletions")}</SelectItem>
                    <SelectItem value="responses">{t("pv.customStyleResponses")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cp-url">{t("pv.customBaseUrl")}</Label>
              <Input
                id="cp-url"
                className="font-mono"
                value={draft.base_url}
                onChange={(e) => setDraft({ ...draft, base_url: e.target.value })}
                placeholder={t("pv.customBaseUrlPlaceholder")}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cp-env">{t("pv.customEnv")}</Label>
                <Input
                  id="cp-env"
                  className="font-mono"
                  value={draft.api_key_env}
                  onChange={(e) => setDraft({ ...draft, api_key_env: e.target.value })}
                  placeholder={t("pv.customEnvPlaceholder")}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cp-model">{t("pv.customModel")}</Label>
                <Input
                  id="cp-model"
                  className="font-mono"
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  placeholder={t("pv.customModelPlaceholder")}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">
                  <label htmlFor="cp-tls">{t("pv.customTls")}</label>
                </div>
                <div className="text-xs text-muted-foreground">{t("pv.customTlsDesc")}</div>
              </div>
              <Switch
                id="cp-tls"
                checked={draft.danger_accept_invalid_certs}
                onCheckedChange={(v) => setDraft({ ...draft, danger_accept_invalid_certs: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomOpen(false)} className="min-h-11">
              {t("common.cancel")}
            </Button>
            <Button onClick={() => void saveCustom()} disabled={savingCustom} className="min-h-11">
              {savingCustom ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Check aria-hidden="true" />}{" "}
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
