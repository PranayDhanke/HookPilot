import { defineConfig } from "drizzle-kit";
import { config } from "./config";

//drizzle config
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: config.postgresUrl },
});
