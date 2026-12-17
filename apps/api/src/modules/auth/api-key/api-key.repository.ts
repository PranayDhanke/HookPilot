import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../../config/database";
import { apiKeys, environments } from "../../../lib/schema";

// Persist only the HMAC digest; the plaintext secret is never stored in PostgreSQL.
export async function insertApiKey(input: {
  environmentId: string;
  name: string;
  prefix: string;
  secretHash: string;
}) {
  const [row] = await db.insert(apiKeys).values({
    environmentId: input.environmentId,
    name: input.name,
    prefix: input.prefix,
    secretHash: input.secretHash,
  }).returning({
    id: apiKeys.id,
    environmentId: apiKeys.environmentId,
    name: apiKeys.name,
    prefix: apiKeys.prefix,
    createdAt: apiKeys.createdAt,
  });
  return row ?? null;
}

// Key lists are always environment-scoped and omit hashes and revoked keys.
export function listApiKeys(environmentId: string) {
  return db.select({
    id: apiKeys.id,
    name: apiKeys.name,
    prefix: apiKeys.prefix,
    createdAt: apiKeys.createdAt,
    lastUsedAt: apiKeys.lastUsedAt,
  }).from(apiKeys)
    .where(and(eq(apiKeys.environmentId, environmentId), isNull(apiKeys.revokedAt)))
    .orderBy(desc(apiKeys.createdAt));
}

// Mark a key revoked once; including environmentId prevents cross-environment revocation.
export async function revokeApiKey(environmentId: string, id: string) {
  const [row] = await db.update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, id), eq(apiKeys.environmentId, environmentId), isNull(apiKeys.revokedAt)))
    .returning({ id: apiKeys.id });
  return row ?? null;
}

// Load the key's environment and workspace together for API-key authentication context.
export async function findApiKeyByPrefix(prefix: string) {
  const [row] = await db.select({
    id: apiKeys.id,
    environmentId: apiKeys.environmentId,
    name: apiKeys.name,
    prefix: apiKeys.prefix,
    secretHash: apiKeys.secretHash,
    revokedAt: apiKeys.revokedAt,
    workspaceId: environments.workspaceId,
  }).from(apiKeys)
    .innerJoin(environments, eq(apiKeys.environmentId, environments.id))
    .where(eq(apiKeys.prefix, prefix)).limit(1);
  return row ?? null;
}

// Track successful authentication for dashboard usage metadata.
export async function markApiKeyUsed(id: string) {
  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, id));
}
