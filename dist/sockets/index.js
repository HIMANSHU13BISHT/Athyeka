"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initSocket = initSocket;
exports.getIO = getIO;
exports.emitToRoles = emitToRoles;
exports.emitToAllStaff = emitToAllStaff;
const socket_io_1 = require("socket.io");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
let io = null;
function initSocket(httpServer) {
    io = new socket_io_1.Server(httpServer, {
        cors: {
            origin: [env_1.env.clientOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
            credentials: true,
        },
    });
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token ||
                socket.handshake.headers.authorization?.replace("Bearer ", "");
            if (!token) {
                return next(new Error("Unauthorized"));
            }
            const decoded = jsonwebtoken_1.default.verify(token, env_1.env.jwtSecret);
            socket.data.user = decoded;
            next();
        }
        catch {
            next(new Error("Invalid token"));
        }
    });
    io.on("connection", (socket) => {
        const user = socket.data.user;
        socket.join(`role:${user.role}`);
        socket.join(`user:${user.id}`);
        // Admin gets all role channels for oversight
        if (user.role === "SUPER_ADMIN") {
            socket.join("role:RECEPTION");
            socket.join("role:KITCHEN");
            socket.join("role:WAITER");
        }
        socket.join("all:staff");
        socket.emit("connected", {
            message: "Connected to SmartServe AI real-time hub",
            role: user.role,
        });
        socket.on("disconnect", () => {
            // handled automatically
        });
    });
    console.log("[Socket.IO] Real-time server initialized");
    return io;
}
function getIO() {
    return io;
}
function emitToRoles(roles, event, payload) {
    if (!io)
        return;
    const targets = new Set(roles.map((r) => `role:${r}`));
    targets.add("role:SUPER_ADMIN");
    targets.forEach((room) => {
        io.to(room).emit(event, payload);
    });
}
function emitToAllStaff(event, payload) {
    if (!io)
        return;
    io.to("all:staff").emit(event, payload);
}
