import { eq } from "drizzle-orm";
import { db } from "../../config/database";
import { environments } from "../../lib/schema";
import { getOrAddAccount, setActiveEnvironment } from "../../services/redis/account";

export const findEnvironmentContextForUser = getOrAddAccount;
export const selectActiveEnvironment = setActiveEnvironment;

export function listEnvironments(workspaceId: string) {
  return db
    .select({ id: environments.id, name: environments.name })
    .from(environments)
    .where(eq(environments.workspaceId, workspaceId));
}
