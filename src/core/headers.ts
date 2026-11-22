export type ZetaLanguage = "JAPANESE" | "ENGLISH" | "KOREAN";

export const CLIENT_TYPE = "app";
export const DEVICE_TYPE = "android";
export const SENTRY_PUBLIC_KEY = "fd83742acfe641a1888315dbc022c936";

/**
 * Locale-to-language mapping from the reference client. Unknown values fall back
 * to English; the match is exact (e.g. `ko-KR` is not mapped by the reference).
 */
const LANGUAGE_MAP: Record<string, ZetaLanguage> = {
  ja: "JAPANESE",
  "ja-JP": "JAPANESE",
  en: "ENGLISH",
  "en-US": "ENGLISH",
  ko: "KOREAN",
};

export function languageFromLocale(
  locale: string | null | undefined,
): ZetaLanguage {
  if (!locale) return "ENGLISH";
  return LANGUAGE_MAP[locale] ?? "ENGLISH";
}

/** Best-effort default language: browser locale, then Intl, then English. */
export function detectLanguage(): ZetaLanguage {
  if (typeof navigator !== "undefined" && navigator.language) {
    return languageFromLocale(navigator.language);
  }
  try {
    return languageFromLocale(new Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return "ENGLISH";
  }
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function generateTraceId(): string {
  return randomHex(16);
}

export function generateSpanId(): string {
  return randomHex(8);
}

export function generateSampleRand(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

export interface SentryTraceOptions {
  transaction?: string;
  traceId?: string;
  sampleRand?: number;
}

/**
 * Per-client Sentry transaction state (the reference keeps this in module
 * globals). `traceId` is reused across requests until the next
 * {@link startSentryTransaction}; a fresh span id is generated per request.
 */
export interface SentryContext {
  traceId?: string;
  transaction?: string;
  sampleRand?: number;
}

/** Mirrors the reference `startSentryTransaction`: new trace id and sample rand. */
export function startSentryTransaction(
  context: SentryContext,
  name: string,
): void {
  context.traceId = generateTraceId();
  context.transaction = name;
  context.sampleRand = generateSampleRand();
}

/** `sentry-trace` + `baggage`, matching the reference client's format. */
export function getSentryTraceHeaders(
  appVersion: string,
  options: SentryTraceOptions = {},
): Record<string, string> {
  const traceId = options.traceId ?? generateTraceId();
  const spanId = generateSpanId();
  const transaction = options.transaction ?? "Splash";
  const sampleRand = options.sampleRand ?? generateSampleRand();
  const sampled = "0";
  const release = `zeta-chat@${appVersion}-web`;

  const baggage =
    `sentry-environment=production,` +
    `sentry-release=${release},` +
    `sentry-public_key=${SENTRY_PUBLIC_KEY},` +
    `sentry-trace_id=${traceId},` +
    `sentry-transaction=${transaction},` +
    `sentry-sampled=${sampled},` +
    `sentry-sample_rand=${sampleRand},` +
    `sentry-sample_rate=0.001`;

  return {
    "sentry-trace": `${traceId}-${spanId}-${sampled}`,
    baggage,
  };
}

export interface HeaderContext {
  deviceId: string;
  appVersion: string;
  language: ZetaLanguage;
  /** Set to false to omit `sentry-trace` and `baggage`. Defaults to true. */
  sentry?: boolean;
  /**
   * Mutable Sentry trace state. When omitted, {@link buildCommonHeaders}
   * initializes it once on the context, so subsequent calls reuse the trace id.
   */
  sentryContext?: SentryContext;
}

/** The common header set from api-spec §2, with the reference's casing. */
export function buildCommonHeaders(
  context: HeaderContext,
): Record<string, string> {
  const headers: Record<string, string> = {
    accept: "application/json, text/plain, */*",
    "x-client-version": context.appVersion,
    "x-client-native-version": context.appVersion,
    "x-client-type": CLIENT_TYPE,
    "x-device-type": DEVICE_TYPE,
    "x-user-language": context.language,
    "x-sticky": context.deviceId,
  };

  if (context.sentry !== false) {
    const sentry = context.sentryContext ?? (context.sentryContext = {});
    if (!sentry.traceId) sentry.traceId = generateTraceId();
    if (sentry.sampleRand === undefined) sentry.sampleRand = generateSampleRand();
    Object.assign(
      headers,
      getSentryTraceHeaders(context.appVersion, {
        traceId: sentry.traceId,
        transaction: sentry.transaction,
        sampleRand: sentry.sampleRand,
      }),
    );
  }

  return headers;
}
