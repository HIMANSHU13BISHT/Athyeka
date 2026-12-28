// import http from "http";
// import express from "express";
// import cors from "cors";
// import helmet from "helmet";
// import morgan from "morgan";
// import { env } from "./config/env";
// import { connectDB } from "./config/db";
// import { getRedis } from "./config/redis";
// import { initSocket } from "./sockets";
// import apiRoutes from "./routes";
// import { errorHandler } from "./middleware/errorHandler";

// async function bootstrap() {
//   await connectDB();
//   getRedis();

//   const app = express();
//   const server = http.createServer(app);

//   initSocket(server);

//   app.use(helmet({ crossOriginResourcePolicy: false }));
//   app.use(
//     cors({
//       origin: [env.clientOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
//       credentials: true,
//     })
//   );
//   app.use(express.json({ limit: "10mb" }));
//   app.use(morgan("dev"));

//   app.use("/api", apiRoutes);

//   app.use((_req, res) => {
//     res.status(404).json({ success: false, message: "API route not found" });
//   });

//   app.use(errorHandler);

//   server.listen(env.port, () => {
//     console.log(`[SmartServe API] Running on http://localhost:${env.port}`);
//   });
// }

// bootstrap().catch((err) => {
//   console.error("[Fatal] Failed to start backend:", err);
//   process.exit(1);
// });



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

  // CORS configuration
  const allowedOrigins = [
    ...env.clientOrigin.split(",").map((origin) => origin.trim()),
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ].filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests without an Origin header (e.g. server-to-server)
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }

        console.error("[CORS] Blocked origin:", origin);
        return callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
      methods: [
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
      ],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
      ],
    })
  );

  // Security middleware
  app.use(helmet({ crossOriginResourcePolicy: false }));

  // Body parser
  app.use(express.json({ limit: "10mb" }));

  // Request logger
  app.use(morgan("dev"));

  // Initialize Socket.IO
  initSocket(server);

  // API routes
  app.use("/api", apiRoutes);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: "API route not found",
    });
  });

  // Global error handler
  app.use(errorHandler);

  server.listen(env.port, () => {
    console.log(
      `[SmartServe API] Running on port ${env.port}`
    );
    console.log("[CORS] Allowed origins:", allowedOrigins);
  });
}

bootstrap().catch((err) => {
  console.error("[Fatal] Failed to start backend:", err);
  process.exit(1);
});
