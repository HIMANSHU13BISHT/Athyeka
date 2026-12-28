"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createBranch = exports.listBranches = exports.createBranchSchema = void 0;
const zod_1 = require("zod");
const Branch_1 = require("../models/Branch");
const auditService_1 = require("../services/auditService");
const errorHandler_1 = require("../middleware/errorHandler");
exports.createBranchSchema = zod_1.z.object({
    branchId: zod_1.z.string().min(2).max(16),
    name: zod_1.z.string().min(2),
    city: zod_1.z.string().min(2),
    address: zod_1.z.string().default(""),
    phone: zod_1.z.string().default(""),
});
exports.listBranches = (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const branches = await Branch_1.Branch.find({ active: true }).sort({ branchId: 1 }).lean();
    res.json({ success: true, data: branches });
});
exports.createBranch = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const body = req.body;
    const existing = await Branch_1.Branch.findOne({ branchId: body.branchId.toUpperCase() });
    if (existing)
        throw new errorHandler_1.AppError("Branch ID already exists", 409);
    const branch = await Branch_1.Branch.create({
        ...body,
        branchId: body.branchId.toUpperCase(),
    });
    await (0, auditService_1.logAudit)({
        req,
        action: "BRANCH_CREATED",
        entityType: "BRANCH",
        entityId: branch.branchId,
        branchId: branch.branchId,
        summary: `Created branch ${branch.name} (${branch.branchId}) in ${branch.city}`,
    });
    res.status(201).json({ success: true, data: branch });
});
