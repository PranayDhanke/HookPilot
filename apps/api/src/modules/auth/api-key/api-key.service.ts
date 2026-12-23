import { timingSafeEqual } from "node:crypto";
import { AppError } from "../../../utils/AppError";
import { generateApiKey, getApiHashKey } from "../../../utils/api-key";
import { getOrAddAccount } from "../../../services/redis/account";
import {
  cacheApiKey,
  getApiKeyUsage,
  getCachedApiKey,
  invalidateCachedApiKey,
  recordApiKeyUsage,
  type CachedApiKey,
} from "../../../services/redis/api-key";
import {
  insertApiKey,
  findApiKeyByPrefix,
  listApiKeys as listApiKeysInRepository,
  revokeApiKey as revokeApiKeyInRepository,
} from "./api-key.repository";

// Verify the secret without a timing leak and return only the key's trusted scope.
export async function authenticateApiKey(rawKey: string) {
  const prefix = rawKey.slice(0, 24);
  let record: CachedApiKey | null = null;
  try {
    record = await getCachedApiKey(prefix);
  } catch {
    // Redis outages fall back to PostgreSQL so existing valid keys keep working.
  }
  if (!record) {
    const stored = await findApiKeyByPrefix(prefix);
    if (!stored || stored.revokedAt) return null;
    record = {
      keyId: stored.id,
      environmentId: stored.environmentId,
      workspaceId: stored.workspaceId,
      secretHash: stored.secretHash,
    };
    try {
      await cacheApiKey(prefix, record);
    } catch {
      // A cache write failure does not invalidate the database-backed result.
    }
  }
  const expected = Buffer.from(record.secretHash, "hex");
  const actual = Buffer.from(getApiHashKey(rawKey), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  try {
    await recordApiKeyUsage(record.keyId);
  } catch {
    // Authentication must still succeed if Redis usage metadata cannot be written.
  }
  return {
    id: record.keyId,
    environmentId: record.environmentId,
    workspaceId: record.workspaceId,
  };
}

// Verify the request's active environment against the cached account and enforce key-management access.
async function getManagedEnvironment(userId: string, environmentId: string) {
  const account = await getOrAddAccount(userId);
  if (!account?.workspace || !["owner", "admin"].includes(account.role ?? "")) {
    throw new AppError(403, "Workspace admin access required");
  }
  const environment = account.environments.find((item) => item.id === environmentId);
  if (!environment) {
    throw new AppError(403, "Selected environment is unavailable");
  }
  return environment;
}

// Bind each new key to the already selected environment; return the secret only at creation.
export async function createApiKey(input: {
  userId: string;
  environmentId: string;
  name: string;
}) {
  const environment = await getManagedEnvironment(input.userId, input.environmentId);
  const generated = generateApiKey(
    environment.name === "production" ? "production" : "development",
  );
  const key = await insertApiKey({
    environmentId: environment.id,
    name: input.name,
    prefix: generated.keyPrefix,
    secretHash: generated.keyHash,
  });
  if (!key) throw new AppError(500, "Could not create API key");
  return {
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    secret: generated.rawKey,
    environment: environment.name,
    createdAt: key.createdAt,
  };
}

// Only expose non-secret key metadata for the selected environment.
export async function listApiKeys(input: {
  userId: string;
  environmentId: string;
}) {
  const environment = await getManagedEnvironment(input.userId, input.environmentId);
  const keys = await listApiKeysInRepository(environment.id);
  let usage: (string | null)[] = [];
  try {
    usage = await getApiKeyUsage(keys.map((key) => key.id));
  } catch {
    // Use the persisted timestamp if the Redis usage cache is unavailable.
  }
  return keys.map((key, index) => ({
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    createdAt: key.createdAt,
    lastUsedAt: usage[index] ? new Date(usage[index] as string) : key.lastUsedAt,
  }));
}

// Scope revocation to the selected environment so another environment's key cannot be changed.
export async function revokeApiKey(input: {
  userId: string;
  environmentId: string;
  keyId: string;
}) {
  const environment = await getManagedEnvironment(input.userId, input.environmentId);
  const revoked = await revokeApiKeyInRepository(environment.id, input.keyId);
  if (!revoked) throw new AppError(404, "API key not found");
  await invalidateCachedApiKey(revoked.prefix);
  return { id: revoked.id, revoked: true };
}
