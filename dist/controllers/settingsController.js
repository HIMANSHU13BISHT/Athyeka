"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettings = exports.getSettings = void 0;
const RestaurantSettings_1 = require("../models/RestaurantSettings");
const errorHandler_1 = require("../middleware/errorHandler");
exports.getSettings = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    let settings = await RestaurantSettings_1.RestaurantSettings.findOne({ key: "default" }).lean();
    if (!settings) {
        const created = await RestaurantSettings_1.RestaurantSettings.create({ key: "default" });
        res.json({ success: true, data: created.toObject() });
        return;
    }
    res.json({ success: true, data: settings });
});
exports.updateSettings = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const settings = await RestaurantSettings_1.RestaurantSettings.findOneAndUpdate({ key: "default" }, { $set: req.body }, { new: true, upsert: true });
    res.json({ success: true, data: settings });
});
