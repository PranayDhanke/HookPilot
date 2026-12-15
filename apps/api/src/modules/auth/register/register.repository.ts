import { randomBytes } from "node:crypto";
import { db } from "../../../config/database";
import { environments, users, workspaceMembers, workspaces } from "../../../lib/schema";
import { AppError } from "../../../utils/AppError";

function workspaceSlug(displayName: string): string {
  const base = displayName.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "workspace";
  return `${base}-${randomBytes(4).toString("hex")}`;
}

// Persist a new user and provision their initial workspace in one transaction.
export async function createAccount(input: { email: string; displayName: string; passwordHash: string }) {
  try {
    return await db.transaction(async (tx) => {
      const [user] = await tx.insert(users).values({
        email: input.email,
        displayName: input.displayName,
        passwordHash: input.passwordHash,
      }).returning({ id: users.id, email: users.email, displayName: users.displayName });
      if (!user) throw new Error("User creation did not return a row");

      const [workspace] = await tx.insert(workspaces).values({
        name: `${input.displayName}'s workspace`,
        slug: workspaceSlug(input.displayName),
      }).returning({ id: workspaces.id, name: workspaces.name, slug: workspaces.slug });
      if (!workspace) throw new Error("Workspace creation did not return a row");

      await tx.insert(workspaceMembers).values({ workspaceId: workspace.id, userId: user.id, role: "owner" });
      const createdEnvironments = await tx.insert(environments).values([
        { workspaceId: workspace.id, name: "development" },
        { workspaceId: workspace.id, name: "production" },
      ]).returning({ id: environments.id, name: environments.name });

      return { user, workspace, environments: createdEnvironments };
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new AppError(409, "An account with this email already exists", { code: "EMAIL_ALREADY_EXISTS" });
    }
    throw error;
  }
}
