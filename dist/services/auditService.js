"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logAudit = logAudit;
const AuditLog_1 = require("../models/AuditLog");
async function logAudit(params) {
    try {
        await AuditLog_1.AuditLog.create({
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
            actorId: params.req?.user?.id,
            actorName: params.actorName || params.req?.user?.name || "System",
            actorRole: params.actorRole || params.req?.user?.role || "SYSTEM",
            branchId: params.branchId,
            summary: params.summary,
            metadata: params.metadata,
        });
    }
    catch {
        // Non-blocking audit logging
    }
}
