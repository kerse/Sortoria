export type PlatformOperation = "clear" | "load" | "save" | "audio" | "haptics" | "system_bars";

export type PlatformFailure = Readonly<{
  ok: false;
  kind: "unavailable" | "quota" | "serialization" | "unknown";
  operation: PlatformOperation;
  cause?: unknown;
}>;

export type PlatformResult<T> = Readonly<{ ok: true; value: T }> | PlatformFailure;

export type StoredDocument =
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "value"; value: unknown }>
  | Readonly<{ status: "corrupt"; raw: string }>;

export type StoredProgressDocuments = Readonly<{
  primary: StoredDocument;
  backup: StoredDocument;
}>;

export interface ProgressStore {
  load(): Promise<PlatformResult<StoredProgressDocuments>>;
  save(document: unknown): Promise<PlatformResult<void>>;
  quarantinePrimary(): Promise<PlatformResult<void>>;
  clear(): Promise<PlatformResult<void>>;
}

export type LifecycleState = "active" | "background";

export interface LifecyclePort {
  current(): LifecycleState;
  subscribe(listener: (state: LifecycleState) => void): () => void;
}

export interface BackPort {
  subscribe(listener: () => void): () => void;
}

export interface AudioPort {
  play(cue: string, options?: Readonly<{ volume: number }>): Promise<PlatformResult<void>>;
  stopAll(): void;
}

export interface HapticsPort {
  pulse(cue: string): Promise<PlatformResult<void>>;
}

export interface TelemetryPort {
  record(name: string, properties?: Readonly<Record<string, string | number | boolean>>): void;
  flush(): Promise<PlatformResult<void>>;
}
