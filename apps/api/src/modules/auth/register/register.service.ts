import { signJWT } from "../../../lib/jwt";
import { hashPassword } from "../../../utils/password"; 
import { createAccount } from "./register.repository";
import type { RegisterInput } from "./register.schema";

export async function register(input: RegisterInput) {
  const displayName = input.display_name ?? input.email.split("@")[0] ?? "User";
  const passwordHash = await hashPassword(input.password);
  const account = await createAccount({ email: input.email, displayName, passwordHash });

  return { ...account, token: signJWT(account.user.id) };
}
