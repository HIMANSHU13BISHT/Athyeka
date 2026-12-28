import { Notification, NotificationSeverity } from "../models/Notification";
import { UserRole } from "../models/User";
import { cacheExists, cacheSet } from "../config/redis";
import { emitToRoles } from "../sockets";

export interface CreateNotificationInput {
  title: string;
  message: string;
  category:
    | "CUSTOMER_ARRIVAL"
    | "RETURNING_CUSTOMER"
    | "QUEUE"
    | "TABLE_ASSIGNED"
    | "ORDER_NEW"
    | "ORDER_UPDATE"
    | "ORDER_READY"
    | "SERVICE_REQUEST"
    | "SYSTEM"
    | "AI_STATUS";
  severity?: NotificationSeverity;
  targetRoles: UserRole[];
  dedupKey?: string;
  dedupTtlSeconds?: number;
  isSimulated?: boolean;
  payload?: Record<string, unknown>;
}

export async function createAndEmitNotification(
  input: CreateNotificationInput
) {
  if (input.dedupKey) {
    const cacheKey = `notif:dedup:${input.dedupKey}`;
    if (await cacheExists(cacheKey)) {
      return null;
    }
    await cacheSet(cacheKey, "1", input.dedupTtlSeconds ?? 10);
  }

  const targetRoles = Array.from(new Set<UserRole>([...input.targetRoles, "SUPER_ADMIN"]));

  const notification = await Notification.create({
    title: input.title,
    message: input.message,
    category: input.category,
    severity: input.severity || "info",
    targetRoles,
    dedupKey: input.dedupKey,
    isSimulated: input.isSimulated || false,
    payload: input.payload,
  });

  emitToRoles(targetRoles, "notification:new", {
    _id: notification._id,
    title: notification.title,
    message: notification.message,
    category: notification.category,
    severity: notification.severity,
    targetRoles: notification.targetRoles,
    isSimulated: notification.isSimulated,
    payload: notification.payload,
    readBy: [],
    createdAt: notification.createdAt,
  });

  return notification;
}
