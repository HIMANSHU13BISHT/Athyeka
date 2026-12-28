"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAndEmitNotification = createAndEmitNotification;
const Notification_1 = require("../models/Notification");
const redis_1 = require("../config/redis");
const sockets_1 = require("../sockets");
async function createAndEmitNotification(input) {
    if (input.dedupKey) {
        const cacheKey = `notif:dedup:${input.dedupKey}`;
        if (await (0, redis_1.cacheExists)(cacheKey)) {
            return null;
        }
        await (0, redis_1.cacheSet)(cacheKey, "1", input.dedupTtlSeconds ?? 10);
    }
    const targetRoles = Array.from(new Set([...input.targetRoles, "SUPER_ADMIN"]));
    const notification = await Notification_1.Notification.create({
        title: input.title,
        message: input.message,
        category: input.category,
        severity: input.severity || "info",
        targetRoles,
        dedupKey: input.dedupKey,
        isSimulated: input.isSimulated || false,
        payload: input.payload,
    });
    (0, sockets_1.emitToRoles)(targetRoles, "notification:new", {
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
