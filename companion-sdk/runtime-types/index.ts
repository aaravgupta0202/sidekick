// Typed surface Companion authors write logic.ts against.
// See docs/SDK_SPEC.md for the full spec this scaffolds.
//
// Not implemented yet — signatures only, to fix the contract shape before
// the runtime (companion_host / ipc) is built against it.

export declare function request<TParams = unknown, TResult = unknown>(
  intent: string,
  params: TParams
): Promise<TResult>;

export declare function isAvailable(
  type: "desktop" | "mobile",
  capabilityId: string
): boolean;

export declare const state: {
  get<T = unknown>(key: string): T | undefined;
  set<T = unknown>(key: string, value: T): void;
  subscribe<T = unknown>(key: string, handler: (value: T) => void): () => void;
};

export declare const settings: {
  get<T = unknown>(key: string): T | undefined;
};

export interface CompanionLifecycle {
  onInstall?(): void;
  onEnable?(): void;
  onLoad?(): void;
  onActivate?(ctx: unknown): void;
  onSuspend?(): void;
  onResume?(): void;
  onDeactivate?(): void;
  onUnload?(): void;
  onUpdate?(previousVersion: string): void;
  onRemove?(): void;
}
