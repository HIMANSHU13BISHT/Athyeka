import { Request, Response } from "express";
import { Notification } from "../models/Notification";
import { asyncHandler } from "../middleware/errorHandler";

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const role = req.user?.role;
  const filter =
    role && role !== "SUPER_ADMIN" ? { targetRoles: role } : {};

  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  res.json({ success: true, data: notifications });
});

export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) {
    res.json({ success: true });
    return;
  }
  await Notification.findByIdAndUpdate(req.params.id, {
    $addToSet: { readBy: userId },
  });
  res.json({ success: true });
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.user?.id;
  const role = req.user?.role;
  if (!userId) {
    res.json({ success: true });
    return;
  }
  const filter = role && role !== "SUPER_ADMIN" ? { targetRoles: role } : {};
  await Notification.updateMany(filter, { $addToSet: { readBy: userId } });
  res.json({ success: true });
});
