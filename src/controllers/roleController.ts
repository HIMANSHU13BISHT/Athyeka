import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User } from "../models/User";
import { logAudit } from "../services/auditService";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const createStaffSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6).default("smartserve123"),
  role: z.enum(["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"]),
  staffCardId: z.string().trim().optional(),
  branchId: z.string().default("BR-01"),
  assignedZones: z.array(z.string()).default(["Main Hall"]),
});

export const updateStaffSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"]).optional(),
  staffCardId: z.string().trim().optional(),
  branchId: z.string().optional(),
  assignedZones: z.array(z.string()).optional(),
  active: z.boolean().optional(),
});

export const listAllStaff = asyncHandler(async (_req: Request, res: Response) => {
  const staff = await User.find()
    .select("name email role active staffCardId branchId assignedZones lastLoginAt createdAt")
    .sort({ role: 1, name: 1 })
    .lean();
  res.json({ success: true, data: staff });
});

export const createStaff = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof createStaffSchema>;
  const exists = await User.findOne({ email: body.email.toLowerCase() });
  if (exists) throw new AppError("Email already exists", 409);

  const passwordHash = await bcrypt.hash(body.password, 10);
  const user = await User.create({
    name: body.name,
    email: body.email.toLowerCase(),
    passwordHash,
    role: body.role,
    staffCardId: body.staffCardId || undefined,
    branchId: body.branchId,
    assignedZones: body.assignedZones,
    active: true,
  });

  await logAudit({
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

export const updateStaff = asyncHandler(async (req: Request, res: Response) => {
  const body = req.body as z.infer<typeof updateStaffSchema>;
  const user = await User.findByIdAndUpdate(req.params.id, body, { new: true }).select(
    "name email role active staffCardId branchId assignedZones"
  );
  if (!user) throw new AppError("Staff user not found", 404);

  await logAudit({
    req,
    action: "ROLE_UPDATED",
    entityType: "USER",
    entityId: user._id.toString(),
    branchId: user.branchId,
    summary: `Updated staff ${user.name}: role=${user.role}, active=${user.active}, card=${user.staffCardId || "N/A"}`,
  });

  res.json({ success: true, data: user });
});
