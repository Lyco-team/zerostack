import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Cpu,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  Server,
  Settings2,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Onboarding } from "@/views/onboarding";
import { Dashboard, type NavKey } from "@/views/dashboard";
import { ProvidersView } from "@/views/providers-view";
import { ModelsView } from "@/views/models-view";
import { SettingsView } from "@/views/settings-view";
import { GuideView } from "@/views/guide-view";

const NAV: { key: NavKey; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "dashboard", label: "概览", icon: LayoutDashboard },
  { key: "providers", label: "供应商", icon: Server },
  { key: "models", label: "模型", icon: Cpu },
  { key: "settings", label: "设置", icon: Settings2 },
  { key: "guide", label: "引导", icon: BookOpen },
];

export default function App() {
  const [config, setConfig] = useState<ConfigView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nav, setNav] = useState<NavKey>("dashboard");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await api.config();
      setConfig(cfg);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="animate-spin" /> 正在加载配置…
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <AlertCircle className="size-8 text-destructive" />
        <div className="text-lg font-semibold">无法连接到 zerostack lilyco-ui 后端</div>
        <p className="text-sm text-muted-foreground break-words">{error}</p>
        <Button onClick={() => void load()}>
          <RefreshCw /> 重试
        </Button>
      </div>
    );
  }

  if (!config.onboarded) {
    return (
      <>
        <Onboarding
          config={config}
          onConfigChange={setConfig}
          onSkip={() => setConfig((c) => (c ? { ...c, onboarded: true } : c))}
        />
        <Toaster position="top-center" richColors />
      </>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex min-h-dvh bg-background">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-sidebar p-3 md:flex">
          <div className="mb-4 flex items-center gap-2 px-2 py-1.5">
            <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Sparkles className="size-4" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-semibold">lilyco-ui</div>
              <div className="text-[11px] text-muted-foreground">zerostack {config.fork.version}</div>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = nav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setNav(item.key)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <Icon className="size-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto rounded-lg border bg-background/40 p-3 text-xs">
            <div className="text-muted-foreground">当前模型</div>
            <div className="mt-1 truncate font-mono">{config.model ?? "未设置"}</div>
            <div className="truncate font-mono text-muted-foreground">
              {config.provider ?? "—"}
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile header */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background/90 px-4 py-2.5 backdrop-blur md:hidden">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Sparkles className="size-4" />
              </span>
              <div className="leading-tight">
                <div className="text-sm font-semibold">lilyco-ui</div>
                <div className="font-mono text-[11px] text-muted-foreground">
                  {config.provider} / {config.model}
                </div>
              </div>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="刷新配置" onClick={() => void load()}>
                  <RefreshCw />
                </Button>
              </TooltipTrigger>
              <TooltipContent>刷新配置</TooltipContent>
            </Tooltip>
          </header>

          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-10">
            {nav === "dashboard" && <Dashboard config={config} onNavigate={setNav} />}
            {nav === "providers" && (
              <ProvidersView config={config} onConfigChange={setConfig} />
            )}
            {nav === "models" && <ModelsView config={config} onConfigChange={setConfig} />}
            {nav === "settings" && <SettingsView config={config} onConfigChange={setConfig} />}
            {nav === "guide" && (
              <GuideView
                config={config}
                onRestartOnboarding={() => setConfig((c) => (c ? { ...c, onboarded: false } : c))}
              />
            )}
          </main>

          {/* Mobile bottom tab bar */}
          <nav
            className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/95 backdrop-blur md:hidden"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = nav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setNav(item.key)}
                  className={cn(
                    "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
      <Toaster position="top-center" richColors />
    </TooltipProvider>
  );
}
