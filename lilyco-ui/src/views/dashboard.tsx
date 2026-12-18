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
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type NavKey = "dashboard" | "providers" | "models" | "settings" | "guide";

export interface DashboardProps {
  config: ConfigView;
  onNavigate: (key: NavKey) => void;
}

export function Dashboard({ config, onNavigate }: DashboardProps) {
  const { t } = useI18n();
  const provider = config.providers.find((p) => p.name === config.provider);
  const readyProviders = config.providers.filter((p) => p.ready).length;
  const keyedProviders = config.providers.filter((p) => p.key_set || p.env_set).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="relative overflow-hidden rounded-2xl border bg-[#141221] px-5 py-6 sm:px-7">
        <MoonlightBeams />
        <div className="relative z-10 flex flex-col gap-3">
          <h1 className="text-base font-semibold text-white">{t("nav.dashboard")}</h1>
          <Badge variant="outline" className="w-fit border-white/20 bg-black/30 text-white/90">
            <Sparkles aria-hidden="true" className="size-3" />
            {t("db.badge", { ui: config.fork.ui_version, version: config.fork.version })}
          </Badge>
          <div className="flex flex-col gap-1">
            <div className="text-xs text-white/60">{t("db.current")}</div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-semibold text-white sm:text-2xl">
                {config.model ?? t("db.unsetModel")}
              </span>
              <Badge variant="outline" className="border-white/20 bg-black/30 font-mono text-white/80">
                {config.provider ?? t("db.unsetProvider")}
              </Badge>
              {provider?.ready ? (
                <Badge variant="success">
                  <CheckCircle2 aria-hidden="true" className="size-3" /> {t("db.ready")}
                </Badge>
              ) : (
                <Badge variant="warning">{t("db.missingKey")}</Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onNavigate("models")} className="min-h-11">
              <Cpu aria-hidden="true" /> {t("db.getSwitch")}
            </Button>
            <Button
              variant="outline"
              onClick={() => onNavigate("providers")}
              className="min-h-11 border-white/20 bg-black/20 text-white hover:bg-white/10 hover:text-white"
            >
              <KeyRound aria-hidden="true" /> {t("db.configProviders")}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Server aria-hidden="true" className="size-4" /> {t("db.providers")}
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
            {t("db.providersSub", { n: keyedProviders })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Sparkles aria-hidden="true" className="size-4" /> {t("db.quick")}
            </CardDescription>
            <CardTitle className="text-2xl">{config.quick_models.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">{t("db.quickSub")}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription className="flex items-center gap-1.5">
              <Settings2 aria-hidden="true" className="size-4" /> {t("db.ctx")}
            </CardDescription>
            <CardTitle className="text-2xl">
              {config.context_window
                ? config.context_window >= 1_000_000
                  ? `${(config.context_window / 1_000_000).toFixed(1)}M`
                  : `${Math.round(config.context_window / 1000)}K`
                : t("db.auto")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {config.max_tokens != null
              ? t("db.maxTokens", { v: config.max_tokens })
              : t("db.maxTokensDefault")}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal aria-hidden="true" className="size-4" /> {t("db.start")}
          </CardTitle>
          <CardDescription>{t("db.startDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <pre
            role="region"
            tabIndex={0}
            aria-label={t("db.cmdLabel")}
            className="scroll-region overflow-x-auto rounded-lg border bg-background/60 p-3 font-mono text-xs"
          >
            {`# TUI\nzerostack\n\n# One-shot prompt\nzerostack -p "explain this repository"\n\n# Print resolved config\nzerostack --print-config`}
          </pre>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{t("db.configFile")}</span>
            <code className="rounded bg-muted px-1.5 py-0.5 break-all">{config.config_path}</code>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              onClick={() => onNavigate("guide")}
            >
              {t("db.fullGuide")} <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
