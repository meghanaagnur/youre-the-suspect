/**
 * Log Sanitization Utility (`shared/sanitizeLog.ts`)
 *
 * Feature:
 *   Recursively sanitizes arbitrary values before they are written to console logs
 *   so sensitive credentials and massive inline media payloads are never emitted.
 *
 * Use cases:
 *   - Redact API keys, ephemeral auth tokens, secrets, passwords, and Authorization headers.
 *   - Strip base64-encoded inline audio/image payloads (`inlineData.data`, `audio.data`, etc.).
 *   - Guard against circular object references while keeping log output human-readable.
 */

/** Regex identifying sensitive object keys that must always be redacted. */
const SENSITIVE_KEY_PATTERN =
  /api[-_]?key|token|secret|authorization|password|credential|resumptionHandle|newHandle/i;

/** Regex identifying raw inline binary/media data keys. */
const BINARY_DATA_KEY_PATTERN =
  /^(data|inlineData|inline_data|audioData|audioBase64|pcmBuffer|imageBase64|photoBase64|portraitBase64|imageDataUrl|portraitDataUrl|mugshotDataUrl)$/i;

/** Regex identifying base64 data URLs so media bytes are never written to logs. */
const DATA_URL_PATTERN = /^data:(image|audio|video)\/[^;]+;base64,/i;

/** Regex identifying strings that look like Gemini API keys or ephemeral token identifiers. */
const SECRET_STRING_PATTERN = /(AIza[0-9A-Za-z\-_]{20,}|auth_tokens\/[^\s"']+)/g;

/** Regex heuristic for long base64 payloads that should be summarized instead of logged. */
const LONG_BASE64_PATTERN = /^[A-Za-z0-9+/=]{500,}$/;

/**
 * Replaces sensitive tokens or API key patterns inside a string.
 *
 * @param input - Raw string value to inspect.
 * @returns Redacted string or binary placeholder.
 */
function sanitizeString(input: string): string {
  const trimmed = input.trim();
  if (DATA_URL_PATTERN.test(trimmed)) {
    return `[STRIPPED_DATA_URL: ${input.length} chars]`;
  }
  if (LONG_BASE64_PATTERN.test(trimmed)) {
    return `[STRIPPED_BINARY_DATA: ${input.length} chars]`;
  }
  return input.replace(SECRET_STRING_PATTERN, '[REDACTED_SECRET]');
}

/**
 * Recursively clones and sanitizes a value for safe INFO/ERROR logging.
 * Never mutates the original object.
 *
 * @param value - Any value (primitive, array, Error, or object) to sanitize.
 * @param seen - Internal WeakSet used to prevent infinite recursion on circular refs.
 * @returns Safe, JSON-serializable representation with secrets redacted and media stripped.
 */
export function sanitizeForLog(value: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return sanitizeString(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'function') {
    return `[Function: ${value.name || 'anonymous'}]`;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message),
      stack: value.stack ? sanitizeString(value.stack) : undefined,
    };
  }

  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    return `[STRIPPED_BINARY_BUFFER: ${value.byteLength} bytes]`;
  }

  if (typeof value !== 'object') {
    return String(value);
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item, seen));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
      continue;
    }

    if (BINARY_DATA_KEY_PATTERN.test(key)) {
      if (typeof entry === 'string') {
        sanitized[key] = `[STRIPPED_BINARY_DATA: ${entry.length} chars]`;
        continue;
      }
      if (entry && typeof entry === 'object' && 'data' in (entry as Record<string, unknown>)) {
        const record = entry as Record<string, unknown>;
        const dataLen = typeof record.data === 'string' ? record.data.length : 0;
        sanitized[key] = {
          ...sanitizeForLog({ ...record, data: undefined }, seen) as Record<string, unknown>,
          data: `[STRIPPED_BINARY_DATA: ${dataLen} chars]`,
        };
        continue;
      }
    }

    sanitized[key] = sanitizeForLog(entry, seen);
  }

  return sanitized;
}
