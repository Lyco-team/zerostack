import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Cpu,
  Globe,
  LayoutDashboard,
  Loader2,
  Minus,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Server,
  Settings2,
  Sparkles,
  Sun,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
import { LOCALES, useI18n, type LanguageMode } from "@/lib/i18n";
import {
  SCALE_MAX,
  SCALE_MIN,
  SCALE_STEP,
  usePreferences,
  type ThemeMode,
} from "@/lib/preferences";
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

const NAV: { key: NavKey; icon: typeof LayoutDashboard }[] = [
  { key: "dashboard", icon: LayoutDashboard },
  { key: "providers", icon: Server },
  { key: "models", icon: Cpu },
  { key: "settings", icon: Settings2 },
  { key: "guide", icon: BookOpen },
];

const LANG_MODES: LanguageMode[] = ["system", "zh-CN", "en"];
const THEME_MODES: ThemeMode[] = ["system", "dark", "light"];

function LanguageSwitcher() {
  const { mode, locale, setMode, t } = useI18n();
  const label =
    mode === "system"
      ? t("app.langSystem")
      : (LOCALES.find((l) => l.code === mode)?.label ?? mode);
  const short =
    mode === "system" ? (locale === "zh-CN" ? "中·自动" : "EN·auto") : locale === "zh-CN" ? "中" : "EN";
  const next = LANG_MODES[(LANG_MODES.indexOf(mode) + 1) % LANG_MODES.length];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-10 gap-1.5"
          aria-label={`${t("app.switchLang")} (${t("app.languageLabel")}: ${label})`}
          onClick={() => setMode(next)}
        >
          <Globe aria-hidden="true" className="size-4" />
          <span className="text-xs font-medium">{short}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {t("app.languageLabel")}: {label}
      </TooltipContent>
    </Tooltip>
  );
}

function ThemeSwitcher() {
  const { t } = useI18n();
  const { themeMode, setThemeMode, resolvedTheme } = usePreferences();
  const label =
    themeMode === "system"
      ? t("app.themeSystem")
      : themeMode === "dark"
        ? t("app.themeDark")
        : t("app.themeLight");
  const next = THEME_MODES[(THEME_MODES.indexOf(themeMode) + 1) % THEME_MODES.length];
  const Icon = themeMode === "system" ? Monitor : resolvedTheme === "dark" ? Moon : Sun;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="min-h-10 min-w-10"
          aria-label={`${t("app.theme")}: ${label}`}
          onClick={() => setThemeMode(next)}
        >
          <Icon aria-hidden="true" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {t("app.theme")}: {label}
      </TooltipContent>
    </Tooltip>
  );
}

function FontScaleControl() {
  const { scale, setScale } = usePreferences();
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("app.fontScale")}
      className="flex items-center gap-1 rounded-lg border bg-background/40 p-0.5"
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-8 min-h-8"
        disabled={scale <= SCALE_MIN}
        aria-label={t("app.fontScaleDown")}
        onClick={() => setScale(scale - SCALE_STEP)}
      >
        <Minus aria-hidden="true" className="size-3.5" />
      </Button>
      <button
        type="button"
        onClick={() => setScale(100)}
        aria-label={t("app.fontScaleReset")}
        className="min-w-11 rounded px-1 text-xs font-medium tabular-nums hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        {scale}%
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 min-h-8"
        disabled={scale >= SCALE_MAX}
        aria-label={t("app.fontScaleUp")}
        onClick={() => setScale(scale + SCALE_STEP)}
      >
        <Plus aria-hidden="true" className="size-3.5" />
      </Button>
    </div>
  );
}

export default function App() {
  const { t } = useI18n();
  const [config, setConfig] = useState<ConfigView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nav, setNav] = useState<NavKey>("dashboard");
  const mainRef = useRef<HTMLElement | null>(null);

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

  const go = useCallback((key: NavKey) => {
    setNav(key);
    // Move focus to the main landmark so keyboard/screen-reader users land on the new view.
    window.requestAnimationFrame(() => mainRef.current?.focus());
  }, []);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-dvh items-center justify-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2 aria-hidden="true" className="animate-spin" /> {t("app.loading")}
      </div>
    );
  }

  if (error || !config) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <AlertCircle aria-hidden="true" className="size-8 text-destructive" />
        <h1 className="text-lg font-semibold">{t("app.errorTitle")}</h1>
        <p className="break-words text-sm text-muted-foreground">{error}</p>
        <Button onClick={() => void load()}>
          <RefreshCw aria-hidden="true" /> {t("app.retry")}
        </Button>
      </main>
    );
  }

  if (!config.onboarded) {
    return (
      <>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
        >
          {t("app.skipToContent")}
        </a>
        <main id="main-content" tabIndex={-1} className="focus:outline-none">
          <Onboarding
            config={config}
            onConfigChange={setConfig}
            onSkip={() => setConfig((c) => (c ? { ...c, onboarded: true } : c))}
          />
        </main>
        <Toaster position="top-center" richColors />
      </>
    );
  }

  const currentLabel = t(`nav.${nav}`);

  return (
    <TooltipProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        {t("app.skipToContent")}
      </a>
      <div className="flex min-h-dvh bg-background">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-sidebar p-3 md:flex">
          <div className="mb-4 flex flex-col gap-2 px-2 py-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Sparkles aria-hidden="true" className="size-4" />
              </span>
              <div className="leading-tight">
                <div className="text-sm font-semibold">lilyco-ui</div>
                <div className="text-[11px] text-muted-foreground">
                  zerostack {config.fork.version}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <LanguageSwitcher />
              <ThemeSwitcher />
              <div className="ml-auto">
                <FontScaleControl />
              </div>
            </div>
          </div>
          <nav aria-label={t("app.navLabel")} className="flex flex-col gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = nav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => go(item.key)}
                  className={cn(
                    "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {t(`nav.${item.key}`)}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto rounded-lg border bg-background/40 p-3 text-xs">
            <div className="text-muted-foreground">{t("app.currentModel")}</div>
            <div className="mt-1 truncate font-mono">{config.model ?? t("app.unset")}</div>
            <div className="truncate font-mono text-muted-foreground">
              {config.provider ?? "—"}
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile header */}
          <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b bg-background/90 px-4 py-2.5 backdrop-blur md:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Sparkles aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-semibold">lilyco-ui</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">
                  {config.provider} / {config.model}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <ThemeSwitcher />
              <LanguageSwitcher />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("app.refresh")}
                    onClick={() => void load()}
                  >
                    <RefreshCw aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("app.refresh")}</TooltipContent>
              </Tooltip>
            </div>
          </header>

          <main
            id="main-content"
            ref={mainRef}
            tabIndex={-1}
            className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-24 focus:outline-none md:px-8 md:py-7 md:pb-10"
          >
            <span className="sr-only" role="status" aria-live="polite">
              {currentLabel}
            </span>
            {nav === "dashboard" && <Dashboard config={config} onNavigate={go} />}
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
            aria-label={t("app.navLabel")}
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
                  aria-current={active ? "page" : undefined}
                  onClick={() => go(item.key)}
                  className={cn(
                    "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/60",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  {t(`nav.${item.key}`)}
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
