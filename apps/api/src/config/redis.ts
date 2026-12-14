import Redis from "ioredis";
import { config } from "./config";
import { logger } from "../lib/logger";

const MAX_RETRIES = 10;
const INITIAL_RETRY_DELAY_MS = 1000;
const MAX_RETRY_DELAY_MS = 30000;

const createRedisClient = (name: string) => {
  const client = new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    retryStrategy: (times: number) => {
      if (times > MAX_RETRIES) {
        logger.error({ name, times }, "Redis max retries reached");
        return null;
      }
      const delay = Math.min(INITIAL_RETRY_DELAY_MS * Math.pow(2, times - 1), MAX_RETRY_DELAY_MS);
      logger.warn({ name, attempt: times, delayMs: delay }, "Redis retrying connection");
      return delay;
    },
    lazyConnect: true,
  });

  client.on("connect", () => logger.info({ name }, "Redis connected"));
  client.on("ready", () => logger.info({ name }, "Redis ready"));
  client.on("reconnecting", () => logger.warn({ name }, "Redis reconnecting..."));
  client.on("error", (err) => logger.error({ name, err }, "Redis error"));
  client.on("end", () => logger.error({ name }, "Redis connection closed"));

  return client;
};

export const redis = createRedisClient("cache");

export async function initializeRedis() {
  const clients = [redis];

  for (const client of clients) {
    let retries = 0;
    while (retries <= MAX_RETRIES) {
      try {
        await client.connect();
        await client.ping();
        logger.info({ name: client.options?.name }, "Redis client initialized");
        break;
      } catch (error) {
        retries++;
        if (retries > MAX_RETRIES) {
          logger.fatal({ name: client.options?.name, retries }, "Redis startup failed after max retries");
          throw error;
        }
        const delay = Math.min(INITIAL_RETRY_DELAY_MS * Math.pow(2, retries - 1), MAX_RETRY_DELAY_MS);
        logger.warn({ name: client.options?.name, attempt: retries, delayMs: delay }, "Redis connection failed, retrying...");
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  logger.info("All Redis clients initialized");
}
