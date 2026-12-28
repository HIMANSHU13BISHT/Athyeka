import { Request, Response } from "express";
import { AuditLog } from "../models/AuditLog";
import { asyncHandler } from "../middleware/errorHandler";

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const entityType = req.query.entityType as string | undefined;
  const branchId = req.query.branchId as string | undefined;
  const filter: Record<string, unknown> = {};
  if (entityType && entityType !== "ALL") filter.entityType = entityType;
  if (branchId && branchId !== "ALL") filter.branchId = branchId;

  const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(150).lean();
  res.json({ success: true, data: logs });
});
