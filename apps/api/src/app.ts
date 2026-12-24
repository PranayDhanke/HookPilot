import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";

import { config } from "./config/config";
import { requestLogger } from "./middlewares/requestLogger";
import { errorHandler } from "./middlewares/errorHandler";
import { notFoundHandler } from "./middlewares/not-found";

import router from "./routes";
import { recordHttpMetric, renderPrometheusMetrics } from "./lib/metrics";
import { randomUUID } from "node:crypto";

//create the instance of the express into the app
const app: Express = express();

//disable the x-powered-by for the security
app.disable("x-powered-by");

//adding helmet middleware for security
app.use(helmet());

//adding cors
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  }),
);

// Assign a server-generated request id before body parsing so malformed requests
// receive the same support identifier as valid requests.
app.use((_req, res, next) => {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  next();
});

//adding the body parser
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

//adding the compresser to compress the data
app.use(compression());

//adding the logger
app.use(requestLogger);

// Record request totals and latency with bounded method/status labels.
app.use((req, res, next) => {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    if (req.path === "/metrics") return;
    recordHttpMetric(req.method, res.statusCode, Number(process.hrtime.bigint() - started) / 1e9);
  });
  next();
});

// Prometheus scrapes this endpoint; keep it outside the versioned product API.
app.get("/metrics", (_req, res) => {
  res.type("text/plain; version=0.0.4; charset=utf-8").send(renderPrometheusMetrics());
});

//adding the `/` route to the server\
app.get("/", (_, res) => {
  res.status(200).json({
    success: true,
    service: "HookPilot api server is running",
    version: "v1",
    docs: "/api/v1",
  });
});

//adding the routes
app.use("/api/v1", router);

//adding the middlewares
app.use(notFoundHandler); //not found handler
app.use(errorHandler); // error hander

export default app;
