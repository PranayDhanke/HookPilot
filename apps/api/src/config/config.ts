import { env } from "../utils/env";

//creating the config mapping to use in the server
export const config = {
  env: env.NODE_ENV,

  port: env.PORT,

  clientUrl: env.CLIENT_URL,

  postgresUrl: env.POSTGRES_URI,

  redisUrl: env.REDIS_URL,

  JWT_SECRET: env.JWT_SECRET,

  HMAC_SECRET: env.HMAC_SECRET,
};
