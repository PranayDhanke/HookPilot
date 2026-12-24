import { randomBytes } from "node:crypto";
import { db } from "../../config/database";
import { environments, workspaceMembers, workspaces } from "../../lib/schema";
import {
  refreshAccount,
  setActiveWorkspace,
} from "../../services/redis/account";
import { AppError } from "../../utils/AppError";
import { findWorkspaceForUser, updateWorkspace } from "./workspace.repository";
import { listEnvironments } from "../environment/environment.repository";

// Generate a readable, collision-resistant workspace slug.
function slugify(name: string) {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "workspace";
  return `${base}-${randomBytes(4).toString("hex")}`;
}

// Create a workspace, owner membership, and standard environments atomically.
export async function createWorkspace(userId: string, name: string) {
  const created = await db.transaction(async (tx) => {
    const [workspace] = await tx
      .insert(workspaces)
      .values({ name, slug: slugify(name) })
      .returning({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
      });
    if (!workspace) throw new AppError(500, "Could not create workspace");
    await tx
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId, role: "owner" });
    const createdEnvironments = await tx
      .insert(environments)
      .values([
        { workspaceId: workspace.id, name: "development" },
        { workspaceId: workspace.id, name: "production" },
      ])
      .returning({ id: environments.id, name: environments.name });
    return { ...workspace, role: "owner", environments: createdEnvironments };
  });
  await refreshAccount(userId);
  return created;
}

export async function getWorkspace(userId: string, workspaceId: string) {
  const workspace = await findWorkspaceForUser(userId, workspaceId);
  if (!workspace) throw new AppError(404, "Workspace not found");
  return { ...workspace, environments: await listEnvironments(workspace.id) };
}

export async function renameWorkspace(
  userId: string,
  workspaceId: string,
  name: string,
) {
  const workspace = await findWorkspaceForUser(userId, workspaceId);
  if (!workspace) throw new AppError(404, "Workspace not found");
  if (!["owner", "admin"].includes(workspace.role))
    throw new AppError(403, "Workspace admin access required");
  const updated = await updateWorkspace(workspaceId, name);
  await refreshAccount(userId);
  return updated;
}

export async function selectWorkspace(userId: string, workspaceId: string) {
  const account = await setActiveWorkspace(userId, workspaceId);
  if (!account) throw new AppError(404, "Workspace not found for this user");
  return {
    workspace: account.workspace,
    environments: account.environments,
    activeEnvironment: account.activeEnvironment ?? null,
  };
}
