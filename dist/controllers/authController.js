"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listStaff = exports.getMe = exports.logout = exports.login = exports.loginSchema = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const zod_1 = require("zod");
const User_1 = require("../models/User");
const env_1 = require("../config/env");
const errorHandler_1 = require("../middleware/errorHandler");
exports.loginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(4),
});
exports.login = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { email, password } = req.body;
    const user = await User_1.User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
    if (!user || !user.active) {
        throw new errorHandler_1.AppError("Invalid email or password", 401);
    }
    const valid = await bcryptjs_1.default.compare(password, user.passwordHash);
    if (!valid) {
        throw new errorHandler_1.AppError("Invalid email or password", 401);
    }
    user.lastLoginAt = new Date();
    await user.save();
    const token = jsonwebtoken_1.default.sign({ id: user._id.toString(), email: user.email, name: user.name, role: user.role }, env_1.env.jwtSecret, { expiresIn: env_1.env.jwtExpiresIn });
    res.json({
        success: true,
        data: {
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                assignedZones: user.assignedZones,
            },
        },
    });
});
exports.logout = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    res.json({ success: true, message: "Logged out successfully" });
});
exports.getMe = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    if (!req.user)
        throw new errorHandler_1.AppError("Unauthorized", 401);
    const user = await User_1.User.findById(req.user.id).lean();
    res.json({ success: true, data: user });
});
exports.listStaff = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const staff = await User_1.User.find({ active: true })
        .select("name email role assignedZones lastLoginAt")
        .sort({ role: 1, name: 1 })
        .lean();
    res.json({ success: true, data: staff });
});
