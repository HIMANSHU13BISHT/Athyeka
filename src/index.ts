import http from "http";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { connectDB } from "./config/db";
import { getRedis } from "./config/redis";
import { initSocket } from "./sockets";
import apiRoutes from "./routes";
import { errorHandler } from "./middleware/errorHandler";

async function bootstrap() {
  await connectDB();
  getRedis();

  const app = express();
  const server = http.createServer(app);

  initSocket(server);

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: [env.clientOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
      credentials: true,
    })
  );
  app.use(express.json({ limit: "10mb" }));
  app.use(morgan("dev"));

  app.use("/api", apiRoutes);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: "API route not found" });
  });

  app.use(errorHandler);

  server.listen(env.port, () => {
    console.log(`[SmartServe API] Running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error("[Fatal] Failed to start backend:", err);
  process.exit(1);
});
