import http from "http";
import app from "./app";
import { config } from "./config/config";
import { logger } from "./lib/logger";
import { initializeRedis } from "./config/redis";
import { connectDatabase } from "./config/database";
import { gracefulShutdown } from "./lib/shutdown";
import { redis } from "./config/redis";

//creating a new http server with express
const server = http.createServer(app);

//creating a server bootstrap
async function startServer() {
  try {
    //initilizing redis
    await initializeRedis();

    //add database connection
    await connectDatabase();

    //starting the server on specied port
    server.listen(config.port, () => {
      logger.info(`starting the server on port ${config.port} `);
    });

    //adding the gracefull shutdown
    process.on("SIGTERM", async () => {
      await gracefulShutdown(server);
    });

    process.on("SIGINT", async () => {
      await gracefulShutdown(server);
    });
  } catch (error) {
    //handle the unexpected errors
    logger.fatal(error);

    process.exit(1);
  }
}
//start server
startServer();