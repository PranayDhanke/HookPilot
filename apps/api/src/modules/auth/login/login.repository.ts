import { eq } from "drizzle-orm";
import { db } from "../../../config/database";
import {
  environments,
  users,
  workspaceMembers,
  workspaces,
} from "../../../lib/schema";

//fucntion to ge the user by the email for login
export function findUserByEmail(email: string) {
  return db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
}

// Load the same workspace context returned when the account is created.
export async function findAccountByUserId(id: string, selectedWorkspaceId?: string) {
  //get the user
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!user) return null;

  //get the workspace detail for user
  const memberships = await db
    .select({
      role: workspaceMembers.role,
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, id));
  const membership = selectedWorkspaceId
    ? memberships.find((item) => item.id === selectedWorkspaceId)
    : memberships[0];
  if (!membership)
    return { user, workspace: null, environments: [], memberships: [] };

  //get the environment
  const workspaceEnvironments = await db
    .select({ id: environments.id, name: environments.name })
    .from(environments)
    .where(eq(environments.workspaceId, membership.id));

  return {
    user,
    workspace: {
      id: membership.id,
      name: membership.name,
      slug: membership.slug,
    },
    role: membership.role,
    environments: workspaceEnvironments,
    memberships: memberships.map(({ id, name, slug, role }) => ({
      workspace: { id, name, slug },
      role,
    })),
  };
}

// Return every workspace membership for workspace switching and listing.
export async function findWorkspacesByUserId(id: string) {
  return db.select({
    id: workspaces.id,
    name: workspaces.name,
    slug: workspaces.slug,
    role: workspaceMembers.role,
  }).from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, id));
}
