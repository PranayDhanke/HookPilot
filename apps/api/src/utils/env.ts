import { config } from "dotenv";
import { z } from "zod";

//injecting all env to the app using the dot env
config();

//creating the schema for the env using zod
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test", "load-test"]),

  PORT: z.coerce.number().min(1),

  CLIENT_URL: z.url(),

  POSTGRES_URI: z.string().startsWith("postgresql"),

  REDIS_URL: z.string().startsWith("redis"),

  JWT_SECRET: z.string().min(32),

  HMAC_SECRET: z.string().regex(/^[0-9a-fA-F]{64}$/),
});

export const env = envSchema.parse(process.env);
