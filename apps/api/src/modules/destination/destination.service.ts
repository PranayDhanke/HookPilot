import { createCipheriv, randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { config } from "../../config/config";
import { AppError } from "../../utils/AppError";
import { getOrAddAccount } from "../../services/redis/account";
import {
  enqueueDestinationTest,
  findDestination,
  insertDestination,
  listDestinations,
  softDeleteDestination,
  updateDestination,
} from "./destination.repository";

// Encrypt endpoint signing keys with the configured 32-byte HMAC secret.
function encryptSecret(secret: string) {
  const key = Buffer.from(config.HMAC_SECRET, "hex");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return [
    iv.toString("hex"),
    cipher.getAuthTag().toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

async function requireEnvironment(userId: string) {
  const account = await getOrAddAccount(userId);
  if (!account?.activeEnvironment)
    throw new AppError(400, "Select an environment first");
  return account.activeEnvironment.id;
}

async function requireWriteAccess(userId: string) {
  const account = await getOrAddAccount(userId);
  if (!account?.activeEnvironment)
    throw new AppError(400, "Select an environment first");
  if (!["owner", "admin"].includes(account.role ?? ""))
    throw new AppError(403, "Workspace access required");
  return account.activeEnvironment.id;
}

function isPrivateAddress(address: string) {
  try {
    return ipaddr.parse(address).range() !== "unicast";
  } catch {
    return true;
  }
}

async function validateDestinationUrl(value: string) {
  const url = new URL(value);
  if (url.username || url.password)
    throw new AppError(400, "Destination URL cannot contain credentials");
  if (
    url.protocol !== "https:" &&
    !(
      config.env === "development" &&
      ["localhost", "127.0.0.1", "::1"].includes(url.hostname)
    )
  ) {
    throw new AppError(400, "Destination URL must use HTTPS");
  }
  if (
    config.env === "development" &&
    ["localhost", "127.0.0.1", "::1"].includes(url.hostname)
  )
    return;
  if (
    url.hostname.endsWith(".localhost") ||
    url.hostname.endsWith(".local") ||
    url.hostname === "metadata.google.internal"
  )
    throw new AppError(400, "Destination URL resolves to a restricted network");
  try {
    const addresses = await lookup(url.hostname, { all: true, verbatim: true });
    if (
      !addresses.length ||
      addresses.some(({ address }) => isPrivateAddress(address))
    )
      throw new AppError(
        400,
        "Destination URL resolves to a restricted network",
      );
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, "Destination host could not be resolved");
  }
}

export async function getDestinations(
  userId: string,
  input: { limit: number; startingAfter?: string },
) {
  const environmentId = await requireEnvironment(userId);
  const page = await listDestinations(environmentId, input);
  if (!page.cursorFound)
    throw new AppError(
      400,
      "starting_after destination was not found in this environment",
    );
  return {
    data: page.rows,
    has_more: page.hasMore,
    next_cursor: page.hasMore ? (page.rows.at(-1)?.id ?? null) : null,
  };
}

export async function getDestination(userId: string, id: string) {
  const row = await findDestination(await requireEnvironment(userId), id);
  if (!row) throw new AppError(404, "Destination not found");
  return row;
}

export async function createDestination(
  userId: string,
  input: {
    name: string;
    url: string;
    description?: string | null | undefined;
    event_types: string[];
  },
) {
  const environmentId = await requireWriteAccess(userId);
  await validateDestinationUrl(input.url);
  const secret = `whsec_${randomBytes(32).toString("base64url")}`;
  const row = await insertDestination({
    environmentId,
    name: input.name,
    url: input.url,
    description: input.description ?? null,
    signingSecretCiphertext: encryptSecret(secret),
    eventTypes: input.event_types,
  });
  if (!row) throw new AppError(500, "Could not create destination");
  return { ...row, event_types: row.eventTypes, signingSecret: secret };
}

export async function editDestination(
  userId: string,
  id: string,
  input: {
    name?: string | undefined;
    url?: string | undefined;
    description?: string | null | undefined;
    status?: "active" | "disabled" | undefined;
  },
) {
  const environmentId = await requireWriteAccess(userId);
  if (input.url) await validateDestinationUrl(input.url);
  const row = await updateDestination(environmentId, id, input);
  if (!row) throw new AppError(404, "Destination not found");
  return row;
}

export async function deleteDestination(userId: string, id: string) {
  const environmentId = await requireWriteAccess(userId);
  const row = await softDeleteDestination(environmentId, id);
  if (!row) throw new AppError(404, "Destination not found");
  return { id, deleted: true };
}

export async function testDestination(userId: string, id: string) {
  const environmentId = await requireWriteAccess(userId);
  const result = await enqueueDestinationTest(environmentId, id);
  if (!result) throw new AppError(404, "Destination not found");
  if ("disabled" in result)
    throw new AppError(409, "Enable this destination before sending a test");
  return {
    event_id: result.eventId,
    delivery_id: result.deliveryId,
    status: "queued",
  };
}
