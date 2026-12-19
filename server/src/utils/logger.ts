/**
 * Server Structured Logger (`server/src/utils/logger.ts`)
 *
 * Feature:
 *   Centralized server-side INFO and ERROR logging utilities with automatic
 *   secret redaction and inline media stripping.
 *
 * Use cases:
 *   - Log every function call and its sanitized parameters at INFO level.
 *   - Log every Gemini API / Live API invocation (model, prompt, config, output, latency).
 *   - Guarantee API keys and ephemeral auth tokens are never printed to stdout/stderr.
 */

import { sanitizeForLog } from '../../../shared/sanitizeLog.js';

/** Structure describing a logged Gemini API invocation. */
export interface GeminiLogEntry {
  scope: string;
  model: string;
  prompt?: unknown;
  config?: unknown;
  output?: unknown;
  durationMs?: number;
  error?: unknown;
}

/**
 * Formats and writes a structured INFO log line to stdout.
 *
 * @param message - Human-readable summary of the event.
 * @param meta - Optional metadata object (sanitized before printing).
 */
export function logInfo(message: string, meta?: unknown): void {
  const timestamp = new Date().toISOString();
  if (meta === undefined) {
    console.info(`[INFO] ${timestamp} ${message}`);
    return;
  }
  console.info(`[INFO] ${timestamp} ${message}`, JSON.stringify(sanitizeForLog(meta)));
}

/**
 * Formats and writes a structured ERROR log line to stderr.
 *
 * @param message - Human-readable description of the failure.
 * @param error - Caught error object or message.
 * @param meta - Optional context metadata (sanitized before printing).
 */
export function logError(message: string, error?: unknown, meta?: unknown): void {
  const timestamp = new Date().toISOString();
  console.error(
    `[ERROR] ${timestamp} ${message}`,
    JSON.stringify(
      sanitizeForLog({
        error,
        meta,
      })
    )
  );
}

/**
 * Logs entry into a function along with its sanitized parameters at INFO level.
 *
 * @param fnName - Qualified function name (e.g., `analystService.analyzeStatements`).
 * @param params - Parameters passed to the function.
 */
export function logCall(fnName: string, params?: Record<string, unknown>): void {
  logInfo(`CALL ${fnName}`, params ?? {});
}

/**
 * Logs a Gemini API or Live API call with model, prompt, config, and output.
 * Automatically strips inline audio/image payloads and redacts secrets/tokens.
 *
 * @param entry - Gemini call metadata to record.
 */
export function logGeminiCall(entry: GeminiLogEntry): void {
  const sanitized = sanitizeForLog({
    scope: entry.scope,
    model: entry.model,
    durationMs: entry.durationMs,
    prompt: entry.prompt,
    config: entry.config,
    output: entry.output,
    error: entry.error,
  });

  if (entry.error) {
    logError(`GEMINI_ERROR [${entry.scope}] model=${entry.model}`, sanitized);
    return;
  }
  logInfo(`GEMINI_CALL [${entry.scope}] model=${entry.model}`, sanitized);
}
