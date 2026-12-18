import "dotenv/config";
import http from "node:http";
import app from "./app.js";
import pool from "./db/pool.js";
import { initSocket } from "./socket/index.js";
import { runDueRecurringExpenses } from "./services/recurringService.js";
import { logger } from "./utils/logger.js";

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    const result = await pool.query("SELECT NOW()");
    logger.info("db_connected", { now: result.rows[0].now });

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(PORT, () => {
      logger.info("server_listening", { port: PORT });
    });

    // Run due recurring bills on boot and every 15 minutes
    runDueRecurringExpenses().catch((err) =>
      logger.warn("recurring_worker_boot_error", { error: err.message })
    );
    const interval = setInterval(() => {
      runDueRecurringExpenses().catch((err) =>
        logger.warn("recurring_worker_error", { error: err.message })
      );
    }, 15 * 60 * 1000);
    interval.unref();
  } catch (error) {
    logger.error("db_connection_failed", { error: error.message });
    process.exit(1);
  }
}

startServer();
