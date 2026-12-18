import { useState } from "react";
import { BookOpen, KeyRound, Loader2, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ConfigView } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface GuideViewProps {
  config: ConfigView;
  onRestartOnboarding: () => void;
}

export function GuideView({ config, onRestartOnboarding }: GuideViewProps) {
  const { t } = useI18n();
  const [resetting, setResetting] = useState(false);

  async function restart() {
    setResetting(true);
    try {
      await api.resetOnboarding();
      onRestartOnboarding();
    } catch (e) {
      toast.error(t("gv.restartFail"), { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">{t("gv.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("gv.subtitle")}</p>
        </div>
        <Button variant="outline" onClick={() => void restart()} disabled={resetting} className="min-h-10">
          {resetting ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <RefreshCw aria-hidden="true" />
          )}
          {t("gv.restart")}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen aria-hidden="true" className="size-4" /> {t("gv.stepsTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-4 text-sm">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="rounded-lg border p-3">
                <div className="font-medium">{t(`gv.step${n}.title`)}</div>
                <p className="mt-1 text-muted-foreground">{t(`gv.step${n}.body`)}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound aria-hidden="true" className="size-4" /> {t("gv.envTitle")}
            </CardTitle>
            <CardDescription>{t("gv.envDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs">
            {config.providers
              .filter((p) => p.env_var)
              .map((p) => (
                <div key={p.name} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <code className="break-all font-mono">{p.env_var}</code>
                  <span className="text-muted-foreground">{p.name}</span>
                </div>
              ))}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t pt-2">
              <code className="break-all font-mono">ZS_PROVIDER / ZS_MODEL</code>
              <span className="text-muted-foreground">{t("gv.zsProvider")}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <code className="break-all font-mono">ZS_CONFIG_DIR</code>
              <span className="text-muted-foreground">{t("gv.zsConfigDir")}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4" /> {t("gv.secTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p className="break-words">
              {t("gv.sec1A")}
              <code className="break-all">127.0.0.1</code>
              {t("gv.sec1B")}
            </p>
            <p className="break-words">
              {t("gv.sec2A")}
              <code className="ml-1">--lilyco-ui-token</code>
              {t("gv.sec2B")}
              <code className="break-all">LILYCO_UI_TOKEN</code>
              {t("gv.sec2C")}
              <code className="break-all">?token=...</code>
              {t("gv.sec2D")}
            </p>
            <p>{t("gv.sec3")}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="size-4" /> {t("gv.runTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t("gv.fork")}</span>
            <Badge variant="outline">lilyco</Badge>
            <Badge variant="secondary">zerostack {config.fork.version}</Badge>
            <Badge variant="secondary">lilyco-ui {config.fork.ui_version}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <span className="text-muted-foreground">{t("gv.configFile")}</span>
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs break-all">
              {config.config_path}
            </code>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("gv.a11yTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">{t("gv.a11yBody")}</CardContent>
      </Card>
    </div>
  );
}
