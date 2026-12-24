import { and, eq } from "drizzle-orm";
import { db } from "../../config/database";
import { workspaceMembers, workspaces } from "../../lib/schema";

// List workspaces the signed-in user can access.
export function listWorkspaces(userId: string) {
  return db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, userId));
}

// Resolve a workspace only through the user's membership.
export async function findWorkspaceForUser(
  userId: string,
  workspaceId: string,
) {
  const [row] = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(
      and(eq(workspaceMembers.userId, userId), eq(workspaces.id, workspaceId)),
    )
    .limit(1);
  return row ?? null;
}

// Update a workspace after membership has been checked by the service.
export async function updateWorkspace(workspaceId: string, name: string) {
  const [row] = await db
    .update(workspaces)
    .set({ name, updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId))
    .returning({
      id: workspaces.id,
      name: workspaces.name,
      slug: workspaces.slug,
    });
  return row ?? null;
}
