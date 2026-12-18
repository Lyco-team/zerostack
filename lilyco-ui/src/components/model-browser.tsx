import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, Check, AlertCircle, Cpu } from "lucide-react";
import { api } from "@/lib/api";
import type { ModelView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface ModelBrowserProps {
  provider: string;
  /** Transient key used for the fetch/test request (not saved). */
  apiKey?: string;
  selected?: string;
  onSelect: (model: ModelView) => void;
  actionLabel?: string;
  /** Fetch immediately on mount / provider change. */
  autoFetch?: boolean;
}

function formatPrice(v: number | null | undefined): string {
  if (v == null) return "—";
  if (v === 0) return "免费";
  return `$${v.toFixed(2)}/M`;
}

function formatCtx(v: number | null | undefined): string {
  if (!v) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1000) return `${Math.round(v / 1000)}K`;
  return String(v);
}

export function ModelBrowser({
  provider,
  apiKey,
  selected,
  onSelect,
  actionLabel = "选择",
  autoFetch = true,
}: ModelBrowserProps) {
  const [models, setModels] = useState<ModelView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [fetchedFor, setFetchedFor] = useState<string | null>(null);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.fetchModels(provider, apiKey);
      if (id !== reqId.current) return;
      setModels(res.models);
      setFetchedFor(provider);
    } catch (e) {
      if (id !== reqId.current) return;
      setModels([]);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [provider, apiKey]);

  useEffect(() => {
    setQuery("");
    setModels([]);
    setError(null);
    setFetchedFor(null);
    if (autoFetch && provider) void load();
  }, [provider, apiKey, autoFetch, load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || m.display.toLowerCase().includes(q),
    );
  }, [models, query]);

  const shown = filtered.slice(0, 200);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模型 ID 或名称…"
            className="pl-9"
            disabled={loading || models.length === 0}
          />
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          {loading ? "获取中…" : fetchedFor === provider ? "刷新列表" : "获取模型"}
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>获取模型列表失败</AlertTitle>
          <AlertDescription className="break-words">{error}</AlertDescription>
        </Alert>
      )}

      {!loading && !error && fetchedFor === provider && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Cpu className="size-3.5" />
          共 {models.length} 个可用模型{query && `，匹配 ${filtered.length} 个`}
          {filtered.length > shown.length && `，仅显示前 ${shown.length} 个`}
        </div>
      )}

      {models.length > 0 && (
        <div className="max-h-[340px] overflow-y-auto overscroll-contain rounded-lg border">
          <ul className="divide-y divide-border">
            {shown.map((m) => {
              const active = selected === m.id;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(m)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none",
                      active && "bg-accent/70",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-sm">{m.id}</div>
                      {m.display && m.display !== m.id && (
                        <div className="truncate text-xs text-muted-foreground">{m.display}</div>
                      )}
                    </div>
                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                      <Badge variant="outline" className="font-mono">
                        ctx {formatCtx(m.context_length)}
                      </Badge>
                      <Badge variant="secondary" className="font-mono">
                        {formatPrice(m.input_price)} / {formatPrice(m.output_price)}
                      </Badge>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                      {active ? <Check className="size-4" /> : null}
                      <span className="hidden sm:inline">{actionLabel}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!loading && !error && fetchedFor !== provider && (
        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          点击「获取模型」从供应商拉取实时模型列表
        </div>
      )}
      {loading && (
        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          正在向 {provider} 请求模型列表…
        </div>
      )}
    </div>
  );
}
