import { Request, Response } from "express";
import { RestaurantSettings } from "../models/RestaurantSettings";
import { asyncHandler } from "../middleware/errorHandler";

export const getSettings = asyncHandler(async (_req: Request, res: Response) => {
  let settings = await RestaurantSettings.findOne({ key: "default" }).lean();
  if (!settings) {
    const created = await RestaurantSettings.create({ key: "default" });
    res.json({ success: true, data: created.toObject() });
    return;
  }
  res.json({ success: true, data: settings });
});

export const updateSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await RestaurantSettings.findOneAndUpdate(
    { key: "default" },
    { $set: req.body },
    { new: true, upsert: true }
  );
  res.json({ success: true, data: settings });
});
