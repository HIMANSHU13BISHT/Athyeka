"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateStaff = exports.createStaff = exports.listAllStaff = exports.updateStaffSchema = exports.createStaffSchema = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const User_1 = require("../models/User");
const auditService_1 = require("../services/auditService");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createStaffSchema = zod_1.z.object({
    name: zod_1.z.string().min(2),
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(6).default("smartserve123"),
    role: zod_1.z.enum(["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"]),
    staffCardId: zod_1.z.string().trim().optional(),
    branchId: zod_1.z.string().default("BR-01"),
    assignedZones: zod_1.z.array(zod_1.z.string()).default(["Main Hall"]),
});
exports.updateStaffSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).optional(),
    role: zod_1.z.enum(["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"]).optional(),
    staffCardId: zod_1.z.string().trim().optional(),
    branchId: zod_1.z.string().optional(),
    assignedZones: zod_1.z.array(zod_1.z.string()).optional(),
    active: zod_1.z.boolean().optional(),
});
exports.listAllStaff = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const staff = await User_1.User.find()
        .select("name email role active staffCardId branchId assignedZones lastLoginAt createdAt")
        .sort({ role: 1, name: 1 })
        .lean();
    res.json({ success: true, data: staff });
});
exports.createStaff = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const exists = await User_1.User.findOne({ email: body.email.toLowerCase() });
    if (exists)
        throw new errorHandler_1.AppError("Email already exists", 409);
    const passwordHash = await bcryptjs_1.default.hash(body.password, 10);
    const user = await User_1.User.create({
        name: body.name,
        email: body.email.toLowerCase(),
        passwordHash,
        role: body.role,
        staffCardId: body.staffCardId || undefined,
        branchId: body.branchId,
        assignedZones: body.assignedZones,
        active: true,
    });
    await (0, auditService_1.logAudit)({
        req,
        action: "STAFF_CREATED",
        entityType: "USER",
        entityId: user._id.toString(),
        branchId: user.branchId,
        summary: `Created staff ${user.name} (${user.role}) card=${user.staffCardId || "N/A"}`,
    });
    res.status(201).json({
        success: true,
        data: {
            _id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            staffCardId: user.staffCardId,
            branchId: user.branchId,
            assignedZones: user.assignedZones,
            active: user.active,
        },
    });
});
exports.updateStaff = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const user = await User_1.User.findByIdAndUpdate(req.params.id, body, { new: true }).select("name email role active staffCardId branchId assignedZones");
    if (!user)
        throw new errorHandler_1.AppError("Staff user not found", 404);
    await (0, auditService_1.logAudit)({
        req,
        action: "ROLE_UPDATED",
        entityType: "USER",
        entityId: user._id.toString(),
        branchId: user.branchId,
        summary: `Updated staff ${user.name}: role=${user.role}, active=${user.active}, card=${user.staffCardId || "N/A"}`,
    });
    res.json({ success: true, data: user });
});
