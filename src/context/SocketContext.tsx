"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { SOCKET_URL, apiFetch } from "@/lib/api";
import { NotificationItem } from "@/lib/types";
import { playChime } from "@/lib/sound";
import { useAuth } from "./AuthContext";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  markAsRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!token || !user) return;

    apiFetch<{ success: boolean; data: NotificationItem[] }>("/notifications")
      .then((res) => setNotifications(res.data || []))
      .catch(() => {});

    const s = io(SOCKET_URL, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });

    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => setConnected(false));

    s.on("notification:new", (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 50));
      if (notif.severity === "urgent") playChime("alert");
      else if (notif.severity === "success") playChime("success");
      else playChime("order");
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token, user]);

  const unreadCount = notifications.filter(
    (n) => !user || !n.readBy?.includes(user.id)
  ).length;

  const markAsRead = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: "PUT" }).catch(() => {});
    setNotifications((prev) =>
      prev.map((n) =>
        n._id === id && user && !n.readBy.includes(user.id)
          ? { ...n, readBy: [...n.readBy, user.id] }
          : n
      )
    );
  };

  const markAllRead = async () => {
    await apiFetch("/notifications/read-all", { method: "PUT" }).catch(() => {});
    setNotifications((prev) =>
      prev.map((n) =>
        user && !n.readBy.includes(user.id) ? { ...n, readBy: [...n.readBy, user.id] } : n
      )
    );
  };

  return (
    <SocketContext.Provider
      value={{ socket, connected, notifications, unreadCount, markAsRead, markAllRead }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within SocketProvider");
  return ctx;
}
