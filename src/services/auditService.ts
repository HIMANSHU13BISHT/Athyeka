import { AuditLog } from "../models/AuditLog";
import { Request } from "express";

export async function logAudit(params: {
  req?: Request;
  action: string;
  entityType: string;
  entityId?: string;
  branchId?: string;
  summary: string;
  actorName?: string;
  actorRole?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await AuditLog.create({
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
  } catch {
    // Non-blocking audit logging
  }
}
