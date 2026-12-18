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
  const [keyDialog, setKeyDialog] = useState<ProviderView | null>(null);
  const [keyValue, setKeyValue] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [modelsDialog, setModelsDialog] = useState<ProviderView | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState<CustomDraft>(emptyDraft);
  const [savingCustom, setSavingCustom] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function saveKey(remove = false) {
    if (!keyDialog) return;
    if (!remove && !keyValue.trim()) {
      toast.error("请输入 API Key");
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
      toast.success(remove ? "已移除 API Key" : "API Key 已保存");
      setKeyDialog(null);
      setKeyValue("");
    } catch (e) {
      toast.error("保存失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingKey(false);
    }
  }

  async function saveCustom() {
    if (!draft.name.trim() || !draft.base_url.trim()) {
      toast.error("请填写名称和 Base URL");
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
      toast.success("自定义供应商已保存");
      setCustomOpen(false);
      setDraft(emptyDraft);
    } catch (e) {
      toast.error("保存失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingCustom(false);
    }
  }

  async function deleteCustom(name: string) {
    setDeleting(name);
    try {
      const cfg = await api.updateConfig({ remove_custom_providers: [name] });
      onConfigChange(cfg);
      toast.success(`已删除自定义供应商 ${name}`);
    } catch (e) {
      toast.error("删除失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setDeleting(null);
    }
  }

  async function switchTo(providerName: string, model: string) {
    setSwitching(model);
    try {
      const cfg = await api.switchModel(providerName, model);
      onConfigChange(cfg);
      toast.success(`已切换默认模型为 ${model}`, { description: `供应商：${providerName}` });
    } catch (e) {
      toast.error("切换失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSwitching(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">模型供应商</h2>
          <p className="text-sm text-muted-foreground">
            管理 API Key、自定义 OpenAI 兼容网关，并实时获取各供应商的模型列表。
          </p>
        </div>
        <Button onClick={() => setCustomOpen(true)} className="min-h-10">
          <Plus /> 添加自定义供应商
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {config.providers.map((p) => {
          const active = config.provider === p.name;
          return (
            <Card key={p.name} className={active ? "border-primary/70" : undefined}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {p.builtin ? (
                      <Cloud className="size-4 text-muted-foreground" />
                    ) : (
                      <Server className="size-4 text-muted-foreground" />
                    )}
                    <CardTitle className="font-mono text-sm">{p.name}</CardTitle>
                    {active && <Badge variant="default">当前默认</Badge>}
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
                      <KeyRound className="size-3" /> Key {p.key_masked}
                    </Badge>
                  ) : p.env_set ? (
                    <Badge variant="success">环境变量 {p.env_var}</Badge>
                  ) : p.ready ? (
                    <Badge variant="secondary">无需 Key</Badge>
                  ) : (
                    <Badge variant="warning">未配置 Key</Badge>
                  )}
                  {p.key_set && p.env_set && (
                    <Badge variant="outline">另已设置 {p.env_var}</Badge>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <dl className="grid grid-cols-[84px_1fr] gap-x-2 gap-y-1 text-xs">
                  {p.base_url && (
                    <>
                      <dt className="text-muted-foreground">Base URL</dt>
                      <dd className="font-mono break-all">{p.base_url}</dd>
                    </>
                  )}
                  {p.env_var && (
                    <>
                      <dt className="text-muted-foreground">环境变量</dt>
                      <dd className="font-mono">{p.env_var}</dd>
                    </>
                  )}
                  {p.default_model && (
                    <>
                      <dt className="text-muted-foreground">默认模型</dt>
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
                      <KeyRound /> {p.key_set ? "更换 / 移除 Key" : "填写 Key"}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-9"
                    onClick={() => setModelsDialog(p)}
                  >
                    获取模型 / 切换
                  </Button>
                  {p.builtin && KEY_URLS[p.name] && (
                    <Button variant="ghost" size="sm" className="min-h-9" asChild>
                      <a href={KEY_URLS[p.name]} target="_blank" rel="noreferrer">
                        获取 Key <ExternalLink />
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
                      {deleting === p.name ? <Loader2 className="animate-spin" /> : <Trash2 />}
                      删除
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
            <DialogTitle>设置 {keyDialog?.name} 的 API Key</DialogTitle>
            <DialogDescription>
              留空不会覆盖已保存的 Key。Key 将写入本机 config.toml（权限 0600），页面仅显示掩码。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="prov-key">新的 API Key</Label>
            <Input
              id="prov-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={keyValue}
              onChange={(e) => setKeyValue(e.target.value)}
              placeholder={keyDialog?.key_set ? `当前：${keyDialog.key_masked}` : "输入 API Key"}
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
                移除已保存的 Key
              </Button>
            )}
            <Button
              onClick={() => void saveKey(false)}
              disabled={savingKey}
              className="min-h-11"
            >
              {savingKey && <Loader2 className="animate-spin" />} 保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Models dialog */}
      <Dialog open={!!modelsDialog} onOpenChange={(o) => !o && setModelsDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{modelsDialog?.name} · 模型列表</DialogTitle>
            <DialogDescription>
              点击模型即可将其设为 zerostack 的当前默认模型。
            </DialogDescription>
          </DialogHeader>
          {modelsDialog && (
            <ModelBrowser
              provider={modelsDialog.name}
              selected={config.provider === modelsDialog.name ? (config.model ?? undefined) : undefined}
              actionLabel={switching === "__any__" ? "切换中…" : "设为当前"}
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
            <DialogTitle>添加自定义供应商</DialogTitle>
            <DialogDescription>
              接入任意 OpenAI / Anthropic / Gemini 兼容网关（vLLM、LiteLLM、公司中转等）。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cp-name">名称（唯一标识）</Label>
              <Input
                id="cp-name"
                className="font-mono"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="例如 lan-vllm"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>协议类型</Label>
                <Select
                  value={draft.provider_type}
                  onValueChange={(v) => setDraft({ ...draft, provider_type: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDER_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>API 风格</Label>
                <Select
                  value={draft.api_style}
                  onValueChange={(v) => setDraft({ ...draft, api_style: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="completions">completions（Chat Completions）</SelectItem>
                    <SelectItem value="responses">responses（Responses API）</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cp-url">Base URL</Label>
              <Input
                id="cp-url"
                className="font-mono"
                value={draft.base_url}
                onChange={(e) => setDraft({ ...draft, base_url: e.target.value })}
                placeholder="http://192.168.1.10:8000/v1"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="cp-env">API Key 环境变量（可选）</Label>
                <Input
                  id="cp-env"
                  className="font-mono"
                  value={draft.api_key_env}
                  onChange={(e) => setDraft({ ...draft, api_key_env: e.target.value })}
                  placeholder="LAN_VLLM_API_KEY"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cp-model">默认模型（可选）</Label>
                <Input
                  id="cp-model"
                  className="font-mono"
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  placeholder="qwen3-coder"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">接受无效 TLS 证书</div>
                <div className="text-xs text-muted-foreground">
                  仅用于自签名证书的局域网网关（存在中间人风险）
                </div>
              </div>
              <Switch
                checked={draft.danger_accept_invalid_certs}
                onCheckedChange={(v) =>
                  setDraft({ ...draft, danger_accept_invalid_certs: v })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomOpen(false)} className="min-h-11">
              取消
            </Button>
            <Button onClick={() => void saveCustom()} disabled={savingCustom} className="min-h-11">
              {savingCustom ? <Loader2 className="animate-spin" /> : <Check />} 保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
