import { AppError } from "../../utils/AppError";
import {
  findEnvironmentContextForUser,
  listEnvironments,
  selectActiveEnvironment,
} from "./environment.repository";

export async function getActiveEnvironmentContext(userId: string) {
  const account = await findEnvironmentContextForUser(userId);
  if (!account?.activeEnvironment)
    throw new AppError(400, "Select a workspace environment first");
  return {
    userId,
    environmentId: account.activeEnvironment.id,
    environment: account.activeEnvironment,
    role: account.role ?? "",
    workspace: account.workspace,
    environments: account.environments,
  };
}

export async function requireActiveEnvironment(userId: string) {
  const context = await getActiveEnvironmentContext(userId);
  return context.environmentId;
}

export async function requireEnvironmentRole(
  userId: string,
  roles: string[],
  message = "Workspace access required",
) {
  const context = await getActiveEnvironmentContext(userId);
  if (!roles.includes(context.role)) throw new AppError(403, message);
  return context.environmentId;
}

export async function requireManagedEnvironment(
  userId: string,
  environmentId: string,
) {
  const account = await findEnvironmentContextForUser(userId);
  if (!account?.workspace || !["owner", "admin"].includes(account.role ?? ""))
    throw new AppError(403, "Workspace admin access required");
  const environment = account.environments.find(
    (item) => item.id === environmentId,
  );
  if (!environment)
    throw new AppError(403, "Selected environment is unavailable");
  return environment;
}

export async function selectEnvironment(userId: string, environmentId: string) {
  const account = await selectActiveEnvironment(userId, environmentId);
  if (!account) throw new AppError(404, "Environment not found for this user");
  return account.activeEnvironment ?? null;
}

export async function getActiveWorkspaceEnvironments(userId: string) {
  const account = await findEnvironmentContextForUser(userId);
  if (!account?.workspace) throw new AppError(404, "Workspace not found");
  return {
    workspace: account.workspace,
    environments: account.environments,
    activeEnvironment: account.activeEnvironment ?? null,
  };
}

export { listEnvironments };
