import { signJWT } from "../../../lib/jwt";
import { verifyPassword } from "../../../utils/password";
import { findAccountByUserId, findUserByEmail } from "./login.repository";
import type { LoginInput } from "./login.schema";
import { saveAccount } from "../../../services/redis/account";

//register function
export async function login(input: LoginInput) {
  //find the user and verify the password
  const [user] = await findUserByEmail(input.email);
  if (!user || !(await verifyPassword(input.password, user.passwordHash)))
    return null;

  //get the account details
  const account = await findAccountByUserId(user.id);
  if (!account) return null;

  //save the user to the redis
  const accountWithSelection = await saveAccount(account);

  //return the user
  return { ...accountWithSelection, token: signJWT(user.id) };
}
