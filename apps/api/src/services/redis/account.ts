import { redis } from "../../config/redis";
import { findAccountByUserId } from "../../modules/auth/login/login.repository";

//account interface
export interface Account {
  user: {
    id: string;
    email: string;
    displayName: string | null;
  };
  workspace: {
    id: string;
    name: string;
    slug: string;
  } | null;
  role?: string;
  environments: {
    id: string;
    name: string;
  }[];
  activeEnvironment?: {
    id: string;
    name: string;
  } | null;
}

//function for the keys
const getKey = (id: string) => `account:${id}`;
const ACCOUNT_TTL_SECONDS = 60 * 60;

//save the account for the 1 hour using ttl
export const saveAccount = async (account: Account) => {
  // Keep the user's selection when refreshing the account cache. New accounts
  // start in development; a stale selection falls back to development.
  const cached = await redis.get(getKey(account.user.id));
  let cachedSelection: Account["activeEnvironment"] = null;

  if (cached) {
    try {
      cachedSelection =
        (JSON.parse(cached) as Account).activeEnvironment ?? null;
    } catch {
      // Replace malformed cache data below.
    }
  }
  const activeEnvironment =
    account.activeEnvironment ??
    account.environments.find((env) => env.id === cachedSelection?.id) ??
    account.environments.find((env) => env.name === "development") ??
    account.environments[0] ??
    null;
  const savedAccount = { ...account, activeEnvironment };
  await redis.set(
    getKey(account.user.id),
    JSON.stringify(savedAccount),
    "EX",
    ACCOUNT_TTL_SECONDS,
  );
  return savedAccount;
};

//function to set new active env
export const setActiveEnvironment = async (
  id: string,
  environmentId: string,
): Promise<Account | null> => {
  const account = await getOrAddAccount(id);
  if (!account) return null;
  const activeEnvironment = account.environments.find(
    (environment) => environment.id === environmentId,
  );
  if (!activeEnvironment) return null;
  const updated = { ...account, activeEnvironment };
  await redis.set(
    getKey(id),
    JSON.stringify(updated),
    "EX",
    ACCOUNT_TTL_SECONDS,
  );
  return updated;
};

//invalide/ remove the account from the reud
export const invalidateAccount = async (id: string) => {
  await redis.del(getKey(id));
};

// Refresh account membership and active-environment data after workspace changes.
export const refreshAccount = async (id: string) => {
  let activeWorkspaceId: string | undefined;
  try {
    const cached = await redis.get(getKey(id));
    if (cached)
      activeWorkspaceId = (JSON.parse(cached) as Account).workspace?.id;
  } catch {
    /* A malformed account cache is safely replaced below. */
  }
  await invalidateAccount(id);
  const refreshed = await findAccountByUserId(id, activeWorkspaceId);
  if (!refreshed) return null;
  return saveAccount(refreshed);
};

// Switch to a workspace the user belongs to, preserving that account's environment choice.
export const setActiveWorkspace = async (
  id: string,
  workspaceId: string,
): Promise<Account | null> => {
  const account = await findAccountByUserId(id, workspaceId);
  if (!account?.workspace) return null;
  const updated = await saveAccount(account);
  return updated;
};

//function to get the room
export const getOrAddAccount = async (id: string): Promise<Account | null> => {
  const cached = await redis.get(getKey(id));
  if (cached) {
    try {
      return JSON.parse(cached) as Account;
    } catch {
      // A malformed cache entry should be discarded and reloaded from PostgreSQL.
      await redis.del(getKey(id));
    }
  }

  //get the account data from the database and save to reis
  const account = await findAccountByUserId(id);
  if (!account) return null;
  await saveAccount(account);
  return account;
};
