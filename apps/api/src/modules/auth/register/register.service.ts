import { signJWT } from "../../../lib/jwt";
import { hashPassword } from "../../../utils/password";
import { createAccount } from "./register.repository";
import type { RegisterInput } from "./register.schema";
import { saveAccount } from "../../../services/redis/account";
import { findAccountByUserId } from "../login/login.repository";

//service fucntion to register a new user
export async function register(input: RegisterInput) {
  //check the input name
  const displayName = input.display_name ?? input.email.split("@")[0] ?? "User";

  //hash the password
  const passwordHash = await hashPassword(input.password);

  //call a repo function to save details in db
  const account = await createAccount({
    email: input.email,
    displayName,
    passwordHash,
  });

  // Cache the same safe account context returned at login; never cache credentials.
  const accountContext = await findAccountByUserId(account.user.id);
  const cachedAccount = accountContext ? await saveAccount(accountContext) : null;

  return {
    ...account,
    ...(cachedAccount ? { activeEnvironment: cachedAccount.activeEnvironment } : {}),
    token: signJWT(account.user.id),
  };
}
