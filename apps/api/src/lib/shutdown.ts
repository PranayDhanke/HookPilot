import { Server as httpServer } from "http";
import { logger } from "./logger";
import { redis } from "../config/redis";
import { disconnectDatabase } from "../config/database";


//adding fixed timeout for the shutdown
const shutdown_timeout = 10_000;

//creting varible to check if the server is already shutting down or not
let isShuttingDown = false;

//new function with promise to close the server
const closeServer = (httpserver: httpServer): Promise<void> => {
  return new Promise<void>((resolve, reject) => {
    httpserver.close((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
};


//creting a shutdown to use the gracefull shutdown
export async function gracefulShutdown(server: httpServer) {
  //check if alreadt shuddown
  if (isShuttingDown) {
    logger.warn("Shutdown already in progress");
    return;
  }
  isShuttingDown = true;

  logger.info("Shutdown initilized");

  //adding force shudown if time limit exceeds
  const forceShutdown = setTimeout(() => {
    logger.error(`Shutdown timed out after ${shutdown_timeout}ms`);

    process.exit(1);
  }, shutdown_timeout);

  try {

    // Stop accepting requests and wait for existing connections to finish.
    await closeServer(server);
    logger.info("HTTP server closed");

    //closing the database connection
    await disconnectDatabase();
    logger.info("databse connections closed");


    //closing the redis connection
    await redis.quit();
    logger.info("Redis connections closed");

    //clear the timeout if connection close on time
    clearTimeout(forceShutdown);

    //terminate the current code
    process.exit(0);
  } catch (error) {
    //handling the unexpected errors

    //clear the timeout if any error
    clearTimeout(forceShutdown);
    logger.error(error);
    process.exit(1);
  }
}
