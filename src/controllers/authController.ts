import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User";
import { env } from "../config/env";
import { AppError, asyncHandler } from "../middleware/errorHandler";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body as z.infer<typeof loginSchema>;
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");

  if (!user || !user.active) {
    throw new AppError("Invalid email or password", 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError("Invalid email or password", 401);
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = jwt.sign(
    { id: user._id.toString(), email: user.email, name: user.name, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"] }
  );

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

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, message: "Logged out successfully" });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw new AppError("Unauthorized", 401);
  const user = await User.findById(req.user.id).lean();
  res.json({ success: true, data: user });
});

export const listStaff = asyncHandler(async (_req: Request, res: Response) => {
  const staff = await User.find({ active: true })
    .select("name email role assignedZones lastLoginAt")
    .sort({ role: 1, name: 1 })
    .lean();
  res.json({ success: true, data: staff });
});
