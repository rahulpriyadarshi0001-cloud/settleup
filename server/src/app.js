import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { requestLogger } from "./middlewares/requestLogger.js";
import { notFoundHandler, errorHandler } from "./middlewares/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";
import inviteRoutes from "./routes/inviteRoutes.js";
import supportRoutes from "./routes/supportRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import { getFxRatesHandler } from "./controllers/v3Controller.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { success: false, message: "Too many requests, please try again later." },
});
app.use("/api", limiter);

// Capture rawBody so webhook HMAC verification checks exact raw payload bytes
app.use(
  express.json({
    limit: "2mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(requestLogger);

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok", message: "SettleUp API is running" });
});

app.get("/api/fx-rates", getFxRatesHandler);
app.use("/api/webhooks", webhookRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/invites", inviteRoutes);
app.use("/api/support", supportRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
