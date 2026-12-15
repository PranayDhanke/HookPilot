import { signJWT } from "../../../lib/jwt";
import { verifyPassword } from "../../../utils/password";
import { findUserByEmail } from "./login.repository";
import type { LoginInput } from "./login.schema";

export async function login(input: LoginInput) {
  const [user] = await findUserByEmail(input.email);
  if (!user || !(await verifyPassword(input.password, user.passwordHash))) return null;

  return {
    token: signJWT(user.id),
    user: { id: user.id, email: user.email, displayName: user.displayName },
  };
}
