export type AppTheme = "light" | "dark";

export type AppShellModel = Readonly<{
  locale: string;
  theme: AppTheme;
  title: string;
  status: string;
}>;

export interface AppHost {
  applyBootstrap(locale: string, theme: AppTheme): void;
  renderShell(model: AppShellModel): void;
  renderFallback(message: string): void;
}

export interface LocalePort {
  preferredLocales(): readonly string[];
}

export interface ThemePort {
  preferredTheme(): AppTheme;
}

export interface ErrorPort {
  report(error: unknown): void;
}

export type AppPorts = Readonly<{
  host: AppHost;
  locale: LocalePort;
  theme: ThemePort;
  errors: ErrorPort;
}>;

export type AppBootResult =
  | Readonly<{ ok: true; locale: string; theme: AppTheme }>
  | Readonly<{ ok: false; error: unknown }>;
