/**
 * Client Structured Logger (`client/src/utils/logger.ts`)
 *
 * Feature:
 *   Browser-side INFO/ERROR logging helper that mirrors server logging conventions
 *   and sanitizes every payload via `shared/sanitizeLog.ts`.
 *
 * Use cases:
 *   - Log all frontend function calls and parameters at INFO level.
 *   - Log every Gemini Live API message/interaction with inline audio stripped.
 *   - Ensure ephemeral tokens and secrets are never printed in DevTools console.
 */

import { sanitizeForLog } from '../../../shared/sanitizeLog.js';

/** Structure describing a logged client-side Gemini Live API event. */
export interface ClientGeminiLogEntry {
  scope: string;
  model: string;
  prompt?: unknown;
  config?: unknown;
  output?: unknown;
}

/**
 * Writes an INFO log entry to the browser console with sanitized metadata.
 *
 * @param message - Summary of the event.
 * @param meta - Optional metadata object.
 */
export function logInfo(message: string, meta?: unknown): void {
  const ts = new Date().toISOString();
  if (meta === undefined) {
    console.info(`[INFO] ${ts} ${message}`);
    return;
  }
  console.info(`[INFO] ${ts} ${message}`, sanitizeForLog(meta));
}

/**
 * Writes an ERROR log entry to the browser console with sanitized details.
 *
 * @param message - Description of the error.
 * @param error - Caught error object or value.
 * @param meta - Optional context metadata.
 */
export function logError(message: string, error?: unknown, meta?: unknown): void {
  const ts = new Date().toISOString();
  console.error(`[ERROR] ${ts} ${message}`, sanitizeForLog({ error, meta }));
}

/**
 * Logs entry into a client function along with its sanitized parameters at INFO level.
 *
 * @param fnName - Qualified function or method name.
 * @param params - Parameters passed to the function.
 */
export function logCall(fnName: string, params?: Record<string, unknown>): void {
  logInfo(`CALL ${fnName}`, params ?? {});
}

/**
 * Logs a client-side Gemini Live API call with model, prompt, config, and output.
 * Automatically strips base64 inline audio/image payloads and redacts tokens.
 *
 * @param entry - Gemini Live event details to log.
 */
export function logGeminiCall(entry: ClientGeminiLogEntry): void {
  logInfo(`GEMINI_CALL [${entry.scope}] model=${entry.model}`, {
    scope: entry.scope,
    model: entry.model,
    prompt: entry.prompt,
    config: entry.config,
    output: entry.output,
  });
}
