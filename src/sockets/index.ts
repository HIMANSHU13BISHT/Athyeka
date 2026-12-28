import { Server as HttpServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { UserRole } from "../models/User";

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: [env.clientOrigin, "http://localhost:3000", "http://127.0.0.1:3000"],
      credentials: true,
    },
  });

  io.use((socket: Socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace("Bearer ", "") as string | undefined);
      if (!token) {
        return next(new Error("Unauthorized"));
      }
      const decoded = jwt.verify(token, env.jwtSecret) as {
        id: string;
        email: string;
        name: string;
        role: UserRole;
      };
      socket.data.user = decoded;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const user = socket.data.user as { id: string; role: UserRole; name: string };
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

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitToRoles(roles: UserRole[], event: string, payload: unknown): void {
  if (!io) return;
  const targets = new Set<string>(roles.map((r) => `role:${r}`));
  targets.add("role:SUPER_ADMIN");
  targets.forEach((room) => {
    io!.to(room).emit(event, payload);
  });
}

export function emitToAllStaff(event: string, payload: unknown): void {
  if (!io) return;
  io.to("all:staff").emit(event, payload);
}
