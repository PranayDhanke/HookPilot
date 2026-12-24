import { redis } from "../../config/redis";

// This cache is short-lived so keys revoked outside this service eventually expire.
const API_KEY_CACHE_TTL_SECONDS = 60;
const API_KEY_USAGE_TTL_SECONDS = 90 * 24 * 60 * 60;

export interface CachedApiKey {
  keyId: string;
  environmentId: string;
  workspaceId: string;
  secretHash: string;
}

const authCacheKey = (prefix: string) => `api-key:auth:${prefix}`;
const usageKey = (id: string) => `api-key:last-used:${id}`;

export async function getCachedApiKey(
  prefix: string,
): Promise<CachedApiKey | null> {
  const value = await redis.get(authCacheKey(prefix));
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "keyId" in parsed &&
      typeof parsed.keyId === "string" &&
      "environmentId" in parsed &&
      typeof parsed.environmentId === "string" &&
      "workspaceId" in parsed &&
      typeof parsed.workspaceId === "string" &&
      "secretHash" in parsed &&
      typeof parsed.secretHash === "string" &&
      /^[a-f0-9]{64}$/i.test(parsed.secretHash)
    ) {
      return parsed as CachedApiKey;
    }
    await redis.del(authCacheKey(prefix));
    return null;
  } catch {
    await redis.del(authCacheKey(prefix));
    return null;
  }
}

export async function cacheApiKey(prefix: string, value: CachedApiKey) {
  await redis.set(
    authCacheKey(prefix),
    JSON.stringify(value),
    "EX",
    API_KEY_CACHE_TTL_SECONDS,
  );
}

export async function invalidateCachedApiKey(prefix: string) {
  await redis.del(authCacheKey(prefix));
}

export async function recordApiKeyUsage(id: string) {
  await redis.set(
    usageKey(id),
    new Date().toISOString(),
    "EX",
    API_KEY_USAGE_TTL_SECONDS,
  );
}

export async function getApiKeyUsage(ids: string[]) {
  if (ids.length === 0) return [];
  return redis.mget(...ids.map(usageKey));
}
