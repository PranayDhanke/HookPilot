import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../config/database";
import { redis } from "../config/redis";

const router: Router = Router();

router.get("/", (_, res) => {
  res.json({
    success: true,
    message: "Server healthy",
  });
});

// Liveness confirms only that the process can answer HTTP requests.
router.get("/live", (_req, res) => res.status(200).json({ success: true, status: "live" }));

// Readiness checks dependencies required for API request handling.
router.get("/ready", async (_req, res) => {
  try {
    await Promise.all([db.execute(sql`SELECT 1`), redis.ping()]);
    return res.status(200).json({ success: true, status: "ready" });
  } catch {
    return res.status(503).json({ success: false, status: "not_ready" });
  }
});

export default router;
