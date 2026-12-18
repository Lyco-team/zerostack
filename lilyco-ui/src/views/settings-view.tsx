import { useEffect, useState } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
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
        if (!Number.isFinite(v) || v <= 0) throw new Error("max_tokens 必须是正整数");
        upd.max_tokens = Math.floor(v);
      }
      if (form.temperature.trim()) {
        const v = Number(form.temperature);
        if (!Number.isFinite(v) || v < 0 || v > 2) throw new Error("temperature 必须在 0 到 2 之间");
        upd.temperature = v;
      }
      if (form.context_window.trim()) {
        const v = Number(form.context_window);
        if (!Number.isFinite(v) || v <= 0) throw new Error("context_window 必须是正整数");
        upd.context_window = Math.floor(v);
      }
      if (form.default_prompt.trim()) upd.default_prompt = form.default_prompt.trim();
      if (form.default_permission_mode.trim())
        upd.default_permission_mode = form.default_permission_mode.trim();
      const cfg = await api.updateConfig(upd);
      onConfigChange(cfg);
      toast.success("设置已保存");
    } catch (e) {
      toast.error("保存失败", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-semibold">基础设置</h2>
        <p className="text-sm text-muted-foreground">
          对应 config.toml 的通用配置项。留空的可选项不会写入配置文件。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>模型与生成参数</CardTitle>
          <CardDescription>当前默认供应商、模型、上下文窗口与采样参数。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label>默认供应商</Label>
            <Select value={form.provider} onValueChange={(v) => set("provider", v)}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="选择供应商" />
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
            <Label htmlFor="st-model">默认模型</Label>
            <Input
              id="st-model"
              className="font-mono"
              value={form.model}
              onChange={(e) => set("model", e.target.value)}
              placeholder="例如 deepseek-v4.1-flash"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-max">max_tokens</Label>
            <Input
              id="st-max"
              type="number"
              min={1}
              value={form.max_tokens}
              onChange={(e) => set("max_tokens", e.target.value)}
              placeholder="16384"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-temp">temperature（0 – 2）</Label>
            <Input
              id="st-temp"
              type="number"
              step="0.1"
              min={0}
              max={2}
              value={form.temperature}
              onChange={(e) => set("temperature", e.target.value)}
              placeholder="留空使用供应商默认"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="st-ctx">context_window（tokens）</Label>
            <Input
              id="st-ctx"
              type="number"
              min={1}
              value={form.context_window}
              onChange={(e) => set("context_window", e.target.value)}
              placeholder="留空自动探测 / 使用目录默认值"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>提示词与权限</CardTitle>
          <CardDescription>默认系统提示词模式与启动时的权限策略。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="st-prompt">default_prompt</Label>
            <Input
              id="st-prompt"
              className="font-mono"
              value={form.default_prompt}
              onChange={(e) => set("default_prompt", e.target.value)}
              placeholder="code"
            />
          </div>
          <div className="grid gap-1.5">
            <Label>default_permission_mode</Label>
            <Select
              value={form.default_permission_mode}
              onValueChange={(v) => set("default_permission_mode", v)}
            >
              <SelectTrigger className="w-full">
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

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save()} disabled={saving} className="min-h-11">
          {saving ? <Loader2 className="animate-spin" /> : <Save />} 保存设置
        </Button>
        <Button
          variant="outline"
          onClick={() => setForm(fromConfig(config))}
          disabled={saving}
          className="min-h-11"
        >
          <RotateCcw /> 还原
        </Button>
      </div>
    </div>
  );
}
