import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { config } from "./config";
import { logger } from "../lib/logger";
import * as schema from "../lib/schema";

const MAX_RETRIES = 10;
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30000;

// Keep one shared pool for Drizzle queries and the connection lifecycle below.
const pool = new Pool({
  connectionString: config.postgresUrl,
  max: 10,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 45000,
});

// Export the typed Drizzle client so application code can query the declared schema.
export const db = drizzle(pool, { schema });

let listenersRegistered = false;

export async function connectDatabase() {
  let retries = 0;

  while (retries <= MAX_RETRIES) {
    try {
      const client = await pool.connect();
      client.release();

      logger.info("PostgreSQL connected");
      setupConnectionListeners();
      return;
    } catch (error) {
      retries++;
      if (retries > MAX_RETRIES) {
        logger.fatal({ retries }, "PostgreSQL connection failed after max retries");
        throw error;
      }
      const delay = Math.min(INITIAL_RETRY_DELAY_MS * Math.pow(2, retries - 1), MAX_RETRY_DELAY_MS);
      logger.warn({ attempt: retries, delayMs: delay }, "PostgreSQL connection failed, retrying...");
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

function setupConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  pool.on("connect", () => logger.info("PostgreSQL client connected"));
  pool.on("remove", () => logger.info("PostgreSQL client disconnected"));
  pool.on("error", (err) => logger.error({ err }, "PostgreSQL pool error"));
}

export async function disconnectDatabase() {
  try {
    await pool.end();
    logger.info("PostgreSQL disconnected");
  } catch (error) {
    logger.error({ error }, "PostgreSQL disconnect failed");
  }
}
