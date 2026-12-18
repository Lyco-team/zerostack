import { MoonlightBeams } from "@lyco-team/lilyco-ui/moonlight";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  KeyRound,
  Server,
  Settings2,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { ConfigView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type NavKey = "dashboard" | "providers" | "models" | "settings" | "guide";

export interface DashboardProps {
  config: ConfigView;
  onNavigate: (key: NavKey) => void;
}

export function Dashboard({ config, onNavigate }: DashboardProps) {
  const provider = config.providers.find((p) => p.name === config.provider);
  const readyProviders = config.providers.filter((p) => p.ready).length;
  const keyedProviders = config.providers.filter((p) => p.key_set || p.env_set).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="relative overflow-hidden rounded-2xl border bg-[#141221] px-5 py-6 sm:px-7">
        <MoonlightBeams />
        <div className="relative z-10 flex flex-col gap-3">
          <Badge variant="outline" className="w-fit border-white/20 bg-black/30 text-white/90">
            <Sparkles className="size-3" /> lilyco-ui {config.fork.ui_version} · zerostack{" "}
            {config.fork.version}
          </Badge>
          <div className="flex flex-col gap-1">
            <div className="text-xs text-white/60">当前默认模型</div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-semibold text-white sm:text-2xl">
                {config.model ?? "未设置"}
              </span>
              <Badge variant="outline" className="border-white/20 bg-black/30 font-mono text-white/80">
                {config.provider ?? "未选择供应商"}
              </Badge>
              {provider?.ready ? (
                <Badge variant="success">
                  <CheckCircle2 className="size-3" /> 已就绪
                </Badge>
              ) : (
                <Badge variant="warning">缺少 API Key</Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onNavigate("models")} className="min-h-11">
              <Cpu /> 获取 / 切换模型
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate("providers")}
              className="min-h-11 border-white/20 bg-black/20 text-white hover:bg-white/10 hover:text-white"
            >
              <KeyRound /> 配置供应商与 Key
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Server className="size-4" /> 可用供应商
            </CardDescription>
            <CardTitle className="text-2xl">
              {readyProviders}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {config.providers.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            其中 {keyedProviders} 个已配置 Key 或环境变量
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Sparkles className="size-4" /> 快捷模型
            </CardDescription>
            <CardTitle className="text-2xl">{config.quick_models.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            可在 zerostack 内用 Alt+M 快速切换
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Settings2 className="size-4" /> 上下文窗口
            </CardDescription>
            <CardTitle className="text-2xl">
              {config.context_window
                ? config.context_window >= 1_000_000
                  ? `${(config.context_window / 1_000_000).toFixed(1)}M`
                  : `${Math.round(config.context_window / 1000)}K`
                : "自动"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            max_tokens {config.max_tokens ?? "默认"}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="size-4" /> 开始使用
          </CardTitle>
          <CardDescription>在终端中直接启动 zerostack，将自动读取这里保存的配置。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <pre className="overflow-x-auto rounded-lg border bg-background/60 p-3 font-mono text-xs">
            {`# 交互式 TUI\nzerostack\n\n# 单次提问\nzerostack -p "解释这个仓库的结构"\n\n# 只查看解析后的配置\nzerostack --print-config`}
          </pre>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>配置文件：</span>
            <code className="rounded bg-muted px-1.5 py-0.5 break-all">{config.config_path}</code>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              onClick={() => onNavigate("guide")}
            >
              查看完整引导 <ArrowRight />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
