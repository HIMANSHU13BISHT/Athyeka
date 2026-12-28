"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const redis_1 = require("./config/redis");
const sockets_1 = require("./sockets");
const routes_1 = __importDefault(require("./routes"));
const errorHandler_1 = require("./middleware/errorHandler");
async function bootstrap() {
    await (0, db_1.connectDB)();
    (0, redis_1.getRedis)();
    const app = (0, express_1.default)();
    const server = http_1.default.createServer(app);
    (0, sockets_1.initSocket)(server);
    app.use((0, helmet_1.default)({ crossOriginResourcePolicy: false }));
    app.use((0, cors_1.default)({
        origin: [env_1.env.clientOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
        credentials: true,
    }));
    app.use(express_1.default.json({ limit: "10mb" }));
    app.use((0, morgan_1.default)("dev"));
    app.use("/api", routes_1.default);
    app.use((_req, res) => {
        res.status(404).json({ success: false, message: "API route not found" });
    });
    app.use(errorHandler_1.errorHandler);
    server.listen(env_1.env.port, () => {
        console.log(`[SmartServe API] Running on http://localhost:${env_1.env.port}`);
    });
}
bootstrap().catch((err) => {
    console.error("[Fatal] Failed to start backend:", err);
    process.exit(1);
});
