type DatabaseErrorInfo = {
  code?: string;
  constraint?: string;
  cause?: unknown;
};

function getErrorInfo(error: unknown): DatabaseErrorInfo | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  return error as DatabaseErrorInfo;
}

/** Drizzle wraps driver errors; walk causes to find PostgreSQL's SQLSTATE safely. */
export function getDatabaseError(error: unknown): DatabaseErrorInfo | undefined {
  let current = error;
  const visited = new Set<unknown>();
  while (current && !visited.has(current)) {
    visited.add(current);
    const info = getErrorInfo(current);
    if (!info) return undefined;
    if (
      typeof info.code === "string" &&
      (/^[0-9A-Z]{5}$/.test(info.code) ||
        ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH"].includes(info.code))
    ) return info;
    current = info.cause;
  }
  return undefined;
}
