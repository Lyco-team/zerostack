import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Star, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView, ModelView } from "@/lib/types";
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
      toast.success(`已切换默认模型：${model}`, { description: `供应商：${provider}` });
    } catch (e) {
      toast.error("切换失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSwitching(false);
    }
  }

  async function saveQuickFromPicked() {
    if (!picked || !providerName) return;
    const name = quickName.trim() || picked.id.replace(/^.*\//, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
    if (!name) {
      toast.error("请填写快捷模型名称");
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
      toast.success(`已保存快捷模型 ${name}`);
      setQuickName("");
    } catch (e) {
      toast.error("保存失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSavingQuick(false);
    }
  }

  async function addQuick() {
    const name = newQuick.name.trim();
    if (!name || !newQuick.provider || !newQuick.model.trim()) {
      toast.error("请填写名称、供应商和模型 ID");
      return;
    }
    setBusyQuick("__add__");
    try {
      const cfg = await api.upsertQuickModel(name, newQuick.provider, newQuick.model.trim());
      onConfigChange(cfg);
      toast.success(`已添加快捷模型 ${name}`);
      setNewQuick({ name: "", provider: newQuick.provider, model: "" });
    } catch (e) {
      toast.error("添加失败", { description: e instanceof Error ? e.message : String(e) });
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
      toast.success(`已切换到 ${q.model}`, { description: `快捷模型：${name}` });
    } catch (e) {
      toast.error("切换失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusyQuick(null);
    }
  }

  async function removeQuick(name: string) {
    setBusyQuick(name);
    try {
      const cfg = await api.deleteQuickModel(name);
      onConfigChange(cfg);
      toast.success(`已删除快捷模型 ${name}`);
    } catch (e) {
      toast.error("删除失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusyQuick(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-semibold">模型获取与切换</h2>
        <p className="text-sm text-muted-foreground">
          实时从供应商获取模型列表，切换 zerostack 默认模型，或保存为快捷模型（Alt+M 切换）。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="size-4 text-primary" /> 当前默认模型
          </CardTitle>
          <CardDescription>
            修改后写入 config.toml 的 <code>provider</code> 与 <code>model</code>，下次启动 zerostack 生效。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline" className="font-mono">
            {config.provider ?? "未设置"}
          </Badge>
          <span className="text-muted-foreground">/</span>
          <Badge variant="default" className="font-mono">
            {config.model ?? "未设置"}
          </Badge>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>从供应商获取模型</CardTitle>
          <CardDescription>
            选择一个供应商后拉取实时模型列表。若该供应商尚未保存 Key，可在下方临时填入用于获取。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>供应商</Label>
              <Select value={providerName} onValueChange={(v) => { setProviderName(v); setPicked(null); setApiKey(""); }}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="选择供应商" />
                </SelectTrigger>
                <SelectContent>
                  {config.providers.map((p) => (
                    <SelectItem key={p.name} value={p.name}>
                      {p.name}
                      {p.key_set ? "（已保存 Key）" : p.ready ? "（无需 Key）" : "（未配置 Key）"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="mv-key">
                临时 API Key（可选{provider?.key_set ? "，留空用已保存的 Key" : ""}）
              </Label>
              <Input
                id="mv-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={provider?.key_masked ? `已保存 ${provider.key_masked}` : "不保存，仅本次请求使用"}
              />
            </div>
          </div>

          {providerName && (
            <ModelBrowser
              provider={providerName}
              apiKey={apiKey.trim() || undefined}
              selected={picked?.id}
              onSelect={(m) => setPicked(m)}
              actionLabel="选择"
              autoFetch
            />
          )}

          {picked && (
            <div className="flex flex-col gap-3 rounded-lg border bg-background/40 p-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Check className="size-4 text-emerald-400" />
                已选择 <span className="font-mono">{picked.id}</span>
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
                >
                  {switching ? <Loader2 className="animate-spin" /> : <Zap />}
                  切换为默认模型
                </Button>
                <div className="flex flex-1 gap-2">
                  <Input
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="快捷模型名称（可选）"
                    className="font-mono"
                  />
                  <Button
                    variant="outline"
                    onClick={() => void saveQuickFromPicked()}
                    disabled={savingQuick}
                    className="min-h-11"
                  >
                    {savingQuick ? <Loader2 className="animate-spin" /> : <Star />}
                    存为快捷模型
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>快捷模型</CardTitle>
          <CardDescription>
            在 zerostack 中通过 <code>Alt+M</code>、<code>/model</code> 或 <code>--quick-model &lt;name&gt;</code> 快速切换。
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {config.quick_models.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              还没有快捷模型。可在上方选择模型后「存为快捷模型」，或在下方手动添加。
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
                        {active && <Badge variant="default">当前</Badge>}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        <span className="font-mono">{q.provider}</span> ·{" "}
                        <span className="font-mono">{q.model}</span>
                        {q.context_window ? ` · ctx ${q.context_window}` : ""}
                        {(q.input_token_cost > 0 || q.output_token_cost > 0) &&
                          ` · $${q.input_token_cost}/$${q.output_token_cost} per M`}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-9"
                        disabled={active || busyQuick === q.name}
                        onClick={() => void useQuick(q.name)}
                      >
                        {busyQuick === q.name ? <Loader2 className="animate-spin" /> : <Zap />}
                        切换
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="min-h-9 text-destructive hover:text-destructive"
                        disabled={busyQuick === q.name}
                        onClick={() => void removeQuick(q.name)}
                      >
                        <Trash2 /> 删除
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="rounded-lg border border-dashed p-4">
            <div className="mb-3 text-sm font-medium">手动添加快捷模型</div>
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto]">
              <Input
                value={newQuick.name}
                onChange={(e) => setNewQuick({ ...newQuick, name: e.target.value })}
                placeholder="名称，如 deepseek"
                className="font-mono"
              />
              <Select
                value={newQuick.provider}
                onValueChange={(v) => setNewQuick({ ...newQuick, provider: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="供应商" />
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
                placeholder="模型 ID"
                className="font-mono"
              />
              <Button
                onClick={() => void addQuick()}
                disabled={busyQuick === "__add__"}
                className="min-h-11 sm:min-h-9"
              >
                {busyQuick === "__add__" ? <Loader2 className="animate-spin" /> : <Plus />}
                添加
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
