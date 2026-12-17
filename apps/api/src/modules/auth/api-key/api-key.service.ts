import { timingSafeEqual } from "node:crypto";
import { AppError } from "../../../utils/AppError";
import { generateApiKey, getApiHashKey } from "../../../utils/api-key";
import { getOrAddAccount } from "../../../services/redis/account";
import {
  insertApiKey,
  findApiKeyByPrefix,
  listApiKeys as listApiKeysInRepository,
  markApiKeyUsed,
  revokeApiKey as revokeApiKeyInRepository,
} from "./api-key.repository";

// Verify the secret without a timing leak and return only the key's trusted scope.
export async function authenticateApiKey(rawKey: string) {
  const record = await findApiKeyByPrefix(rawKey.slice(0, 24));
  if (!record || record.revokedAt) return null;
  const expected = Buffer.from(record.secretHash, "hex");
  const actual = Buffer.from(getApiHashKey(rawKey), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  await markApiKeyUsed(record.id);
  return {
    id: record.id,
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
  return keys.map((key) => ({
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    createdAt: key.createdAt,
    lastUsedAt: key.lastUsedAt,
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
  return { id: revoked.id, revoked: true };
}
