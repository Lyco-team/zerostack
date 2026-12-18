import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeMode = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";

/** Persistent keys shared with the Lilyco UI conventions. */
export const THEME_KEY = "lilyco-theme";
export const SCALE_KEY = "ui-scale";
export const SCALE_MIN = 75;
export const SCALE_MAX = 250;
export const SCALE_STEP = 25;

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage can be disabled
  }
}

function systemTheme(): ResolvedTheme {
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

function readThemeMode(): ThemeMode {
  const saved = readStorage(THEME_KEY);
  return saved === "dark" || saved === "light" || saved === "system" ? saved : "system";
}

function clampScale(v: number): number {
  if (!Number.isFinite(v)) return 100;
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round(v / SCALE_STEP) * SCALE_STEP));
}

function readScale(): number {
  const saved = readStorage(SCALE_KEY);
  if (saved == null) return 100;
  const n = Number(saved);
  return n >= SCALE_MIN && n <= SCALE_MAX ? clampScale(n) : 100;
}

function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved);
  root.classList.toggle("dark", resolved === "dark");
}

function applyScale(pct: number) {
  document.documentElement.style.fontSize = `${(16 * pct) / 100}px`;
}

interface PreferencesValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (m: ThemeMode) => void;
  scale: number;
  setScale: (pct: number) => void;
}

const PreferencesContext = createContext<PreferencesValue>({
  themeMode: "system",
  resolvedTheme: "dark",
  setThemeMode: () => {},
  scale: 100,
  setScale: () => {},
});

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => readThemeMode());
  const [system, setSystem] = useState<ResolvedTheme>(() => systemTheme());
  const [scale, setScaleState] = useState<number>(() => readScale());

  const resolvedTheme: ResolvedTheme = themeMode === "system" ? system : themeMode;

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => setSystem(systemTheme());
    mq?.addEventListener?.("change", onChange);
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY || e.key === null) setThemeModeState(readThemeMode());
      if (e.key === SCALE_KEY || e.key === null) setScaleState(readScale());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      mq?.removeEventListener?.("change", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    applyTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    applyScale(scale);
  }, [scale]);

  const setThemeMode = useCallback((m: ThemeMode) => {
    setThemeModeState(m);
    writeStorage(THEME_KEY, m);
  }, []);

  const setScale = useCallback((pct: number) => {
    const next = clampScale(pct);
    setScaleState(next);
    writeStorage(SCALE_KEY, String(next));
  }, []);

  const value = useMemo(
    () => ({ themeMode, resolvedTheme, setThemeMode, scale, setScale }),
    [themeMode, resolvedTheme, setThemeMode, scale, setScale],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  return useContext(PreferencesContext);
}
