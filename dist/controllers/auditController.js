"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listAuditLogs = void 0;
const AuditLog_1 = require("../models/AuditLog");
const errorHandler_1 = require("../middleware/errorHandler");
exports.listAuditLogs = (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const entityType = req.query.entityType;
    const branchId = req.query.branchId;
    const filter = {};
    if (entityType && entityType !== "ALL")
        filter.entityType = entityType;
    if (branchId && branchId !== "ALL")
        filter.branchId = branchId;
    const logs = await AuditLog_1.AuditLog.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    res.json({ success: true, data: logs });
});
