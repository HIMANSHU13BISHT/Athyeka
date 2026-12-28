import { Request, Response } from "express";
import { z } from "zod";
import { Branch } from "../models/Branch";
import { logAudit } from "../services/auditService";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createBranchSchema = z.object({
  branchId: z.string().min(2).max(16),
  name: z.string().min(2),
  city: z.string().min(2),
  address: z.string().default(""),
  phone: z.string().default(""),
});

export const listBranches = asyncHandler(async (_req: Request, res: Response) => {
  const branches = await Branch.find({ active: true }).sort({ branchId: 1 }).lean();
  res.json({ success: true, data: branches });
});

export const createBranch = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createBranchSchema>;
  const existing = await Branch.findOne({ branchId: body.branchId.toUpperCase() });
  if (existing) throw new AppError("Branch ID already exists", 409);

  const branch = await Branch.create({
    ...body,
    branchId: body.branchId.toUpperCase(),
  });

  await logAudit({
    req,
    action: "BRANCH_CREATED",
    entityType: "BRANCH",
    entityId: branch.branchId,
    branchId: branch.branchId,
    summary: `Created branch ${branch.name} (${branch.branchId}) in ${branch.city}`,
  });

  res.status(201).json({ success: true, data: branch });
});
