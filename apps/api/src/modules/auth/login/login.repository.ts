import { eq } from "drizzle-orm";
import { db } from "../../../config/database";
import { users } from "../../../lib/schema";

export function findUserByEmail(email: string) {
  return db.select({
    id: users.id,
    email: users.email,
    displayName: users.displayName,
    passwordHash: users.passwordHash,
  }).from(users).where(eq(users.email, email)).limit(1);
}
