import { env as cfEnv } from "cloudflare:workers";
import { ApiClient, BibleClient, ImagesClient, SearchClient } from "@youversion/platform-core";

function readRuntimeSecret(name: string): string {
  const cfRecord = cfEnv as unknown as Record<string, unknown> | undefined;
  const fromCf = cfRecord && typeof cfRecord[name] === "string" ? (cfRecord[name] as string).trim() : "";
  if (fromCf) return fromCf;
  if (typeof process !== "undefined" && process.env) {
    const fromProc = (process.env[name] || "").trim();
    if (fromProc) return fromProc;
  }
  return "";
}

export function resolveServerAppKey(request?: Request): string | null {
  const headerKey = request?.headers.get("x-yvp-override-key")?.trim();
  if (headerKey && headerKey.length > 8) return headerKey;
  const envKey =
    readRuntimeSecret("YVP_APP_KEY") ||
    readRuntimeSecret("VITE_YVP_APP_KEY") ||
    readRuntimeSecret("NEXT_PUBLIC_YVP_APP_KEY");
  return envKey.length > 0 ? envKey : null;
}

export function resolvePublicAppKey(): string | null {
  const key =
    readRuntimeSecret("VITE_YVP_APP_KEY") ||
    readRuntimeSecret("NEXT_PUBLIC_YVP_APP_KEY");
  return key.length > 0 ? key : null;
}

export function resolveAuthRedirectUrl(request?: Request): string {
  const configured =
    readRuntimeSecret("VITE_YVP_AUTH_REDIRECT_URL") ||
    readRuntimeSecret("NEXT_PUBLIC_YVP_AUTH_REDIRECT_URL");
  if (configured) return configured;
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      // Fallback below
    }
  }
  return "http://localhost:3000";
}

export function createYouVersionClients(appKey: string) {
  const apiClient = new ApiClient({
    appKey,
    timeout: 9000,
  });
  return {
    apiClient,
    bibleClient: new BibleClient(apiClient),
    searchClient: new SearchClient(apiClient),
    imagesClient: new ImagesClient(apiClient),
  };
}

export function getDayOfYear(date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.max(1, Math.min(366, Math.floor(diff / (1000 * 60 * 60 * 24))));
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
