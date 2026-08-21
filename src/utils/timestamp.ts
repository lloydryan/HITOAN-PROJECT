const TIMESTAMP_KEYS = new Set([
  "seconds",
  "nanoseconds",
  "_seconds",
  "_nanoseconds",
  "type",
]);

type TimestampLike = {
  toMillis?: () => number;
  toDate?: () => Date;
  seconds?: number;
  nanoseconds?: number;
  _seconds?: number;
  _nanoseconds?: number;
};

export function isFieldValueSentinel(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const rec = value as { _methodName?: unknown; _toFieldTransform?: unknown };
  return (
    typeof rec._methodName === "string" ||
    typeof rec._toFieldTransform === "function"
  );
}

function isTimestampPojo(value: object): boolean {
  const rec = value as TimestampLike;
  const seconds = rec.seconds ?? rec._seconds;
  const nanos = rec.nanoseconds ?? rec._nanoseconds;
  if (typeof seconds !== "number") return false;
  if (nanos !== undefined && typeof nanos !== "number") return false;
  return Object.keys(value).every((key) => TIMESTAMP_KEYS.has(key));
}

export function toMillis(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value !== "object") return 0;

  const rec = value as TimestampLike;
  if (typeof rec.toMillis === "function") {
    try {
      const ms = rec.toMillis();
      if (Number.isFinite(ms)) return ms;
    } catch {
      // Fall through to seconds/nanoseconds.
    }
  }

  const seconds = rec.seconds ?? rec._seconds;
  const nanos = rec.nanoseconds ?? rec._nanoseconds ?? 0;
  if (typeof seconds === "number") {
    return seconds * 1000 + nanos / 1e6;
  }

  return 0;
}

export function toDateSafe(value: unknown): Date | undefined {
  const ms = toMillis(value);
  return ms ? new Date(ms) : undefined;
}

/** Make nested Firestore data safe to store in activity logs. */
export function serializeLogData(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value !== "object") return value;
  if (isFieldValueSentinel(value)) return null;
  if (value instanceof Date) return value.getTime();
  if (Array.isArray(value)) return value.map(serializeLogData);

  const rec = value as TimestampLike;
  if (typeof rec.toMillis === "function" || isTimestampPojo(value)) {
    return toMillis(value);
  }

  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    out[key] = serializeLogData(nested);
  }
  return out;
}
