import { useState } from "react";
import { BookOpen, KeyRound, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface GuideViewProps {
  config: ConfigView;
  onRestartOnboarding: () => void;
}

export function GuideView({ config, onRestartOnboarding }: GuideViewProps) {
  const [resetting, setResetting] = useState(false);

  async function restart() {
    setResetting(true);
    try {
      await api.resetOnboarding();
      onRestartOnboarding();
    } catch (e) {
      toast.error("无法重新开始引导", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">使用引导</h2>
          <p className="text-sm text-muted-foreground">
            从零配置到开始编码的完整步骤，以及 lilyco-ui 的能力说明。
          </p>
        </div>
        <Button variant="outline" onClick={() => void restart()} disabled={resetting} className="min-h-10">
          {resetting ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          重新运行引导向导
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-4" /> 四步完成配置
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-4 text-sm">
            {[
              {
                title: "1 · 选择供应商",
                body: "在「供应商」页选择内置供应商（OpenRouter / OpenAI / Anthropic / Gemini / Ollama / OpenCode Zen / OpenCode Go），或添加自定义 OpenAI 兼容网关。",
              },
              {
                title: "2 · 填写 API Key",
                body: "Key 保存在本机 config.toml（权限 0600），页面只显示前 4 位掩码。也可以改用环境变量（如 OPENCODE_API_KEY / OPENROUTER_API_KEY）避免写入磁盘。",
              },
              {
                title: "3 · 获取并选择模型",
                body: "点击「获取模型」向后端实时请求供应商的 /models 接口，按上下文窗口和价格挑选模型，或手动输入模型 ID。",
              },
              {
                title: "4 · 切换与保存",
                body: "在「获取 / 切换模型」页可随时切换默认模型、保存为快捷模型；在「设置」页调整 max_tokens、temperature、context_window 等参数。",
              },
            ].map((s) => (
              <li key={s.title} className="rounded-lg border p-3">
                <div className="font-medium">{s.title}</div>
                <p className="mt-1 text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4" /> 常用环境变量
            </CardTitle>
            <CardDescription>优先级：命令行 &gt; 环境变量 &gt; config.toml</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs">
            {config.providers
              .filter((p) => p.env_var)
              .map((p) => (
                <div key={p.name} className="flex items-center justify-between gap-2">
                  <code className="font-mono">{p.env_var}</code>
                  <span className="text-muted-foreground">{p.name}</span>
                </div>
              ))}
            <div className="flex items-center justify-between gap-2 border-t pt-2">
              <code className="font-mono">ZS_PROVIDER / ZS_MODEL</code>
              <span className="text-muted-foreground">覆盖默认供应商 / 模型</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono">ZS_CONFIG_DIR</code>
              <span className="text-muted-foreground">自定义配置目录</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4" /> 安全说明
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p>
              lilyco-ui 默认只监听 <code>127.0.0.1</code>，并校验 Host 头以防 DNS 重绑定。
            </p>
            <p>
              若需监听非回环地址（例如在局域网其他设备上打开），必须提供访问令牌：
              <code className="ml-1">--lilyco-ui-token</code> 或环境变量{" "}
              <code>LILYCO_UI_TOKEN</code>，访问 URL 需带 <code>?token=...</code>。
            </p>
            <p>API Key 不会以明文返回给前端，写入磁盘时使用原子写入与 0600 权限。</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4" /> 本次运行信息
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Fork：</span>
            <Badge variant="outline">lilyco</Badge>
            <Badge variant="secondary">zerostack {config.fork.version}</Badge>
            <Badge variant="secondary">lilyco-ui {config.fork.ui_version}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="text-muted-foreground">配置文件：</span>
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs break-all">
              {config.config_path}
            </code>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
