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
}

//function for the keys
const getKey = (id: string) => `account:${id}`;
const ACCOUNT_TTL_SECONDS = 60 * 60;

//save the account for the 1 hour using ttl
export const saveAccount = async (account: Account) => {
  await redis.set(
    getKey(account.user.id),
    JSON.stringify(account),
    "EX",
    ACCOUNT_TTL_SECONDS,
  );
};

//invalide/ remove the account from the reud
export const invalidateAccount = async (id: string) => {
  await redis.del(getKey(id));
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
