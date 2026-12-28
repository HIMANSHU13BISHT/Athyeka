"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.markAllRead = exports.markAsRead = exports.listNotifications = void 0;
const Notification_1 = require("../models/Notification");
const errorHandler_1 = require("../middleware/errorHandler");
exports.listNotifications = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const role = req.user?.role;
    const filter = role && role !== "SUPER_ADMIN" ? { targetRoles: role } : {};
    const notifications = await Notification_1.Notification.find(filter)
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
    res.json({ success: true, data: notifications });
});
exports.markAsRead = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user?.id;
    if (!userId) {
        res.json({ success: true });
        return;
    }
    await Notification_1.Notification.findByIdAndUpdate(req.params.id, {
        $addToSet: { readBy: userId },
    });
    res.json({ success: true });
});
exports.markAllRead = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user?.id;
    const role = req.user?.role;
    if (!userId) {
        res.json({ success: true });
        return;
    }
    const filter = role && role !== "SUPER_ADMIN" ? { targetRoles: role } : {};
    await Notification_1.Notification.updateMany(filter, { $addToSet: { readBy: userId } });
    res.json({ success: true });
});
