import crypto from "node:crypto";
import { config } from "../config/config";

//interface for the api key
export interface apiKeyAuth {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
}

//hmac secret
const HMAC_KEY = config.HMAC_SECRET;

//function to generate the api key
export const generateApiKey = (environment: "development" | "production"): apiKeyAuth => {
  //create a prefix
  const prefix = environment === "production" ? "hp_live_" : "hp_test_";

  //create a random secret
  const randomSecret = crypto.randomBytes(24).toString("base64url");

  //create a raw key
  const rawKey = `${prefix}${randomSecret}`;

  // Short prefix for UI display (e.g., "sk_live_aB3dE5fG")
  const keyPrefix = rawKey.slice(0, 24);

  //generate the hash using the hmac also to validate the api key
  const keyHash = crypto
    .createHmac("sha256", HMAC_KEY)
    .update(rawKey)
    .digest("hex");

  return { rawKey, keyPrefix, keyHash };
};

//function to get the hash of api key
export const getApiHashKey = (raw_key: string) => {
  return crypto.createHmac("sha256", HMAC_KEY).update(raw_key).digest("hex");
};
