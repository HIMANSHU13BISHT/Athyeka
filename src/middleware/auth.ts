import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { User, UserRole } from "../models/User";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    const decoded = jwt.verify(token, env.jwtSecret) as {
      id: string;
      email: string;
      name: string;
      role: UserRole;
    };

    const user = await User.findById(decoded.id).select("_id email name role active").lean();
    if (!user || !user.active) {
      res.status(401).json({ success: false, message: "Invalid or inactive user session" });
      return;
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    };
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    if (req.user.role === "SUPER_ADMIN") {
      next();
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Access denied for role ${req.user.role}`,
      });
      return;
    }
    next();
  };
}

export function authenticateAIServiceOrUser(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const apiKey = req.headers["x-ai-service-key"];
  if (apiKey && apiKey === env.aiServiceApiKey) {
    next();
    return;
  }
  authenticate(req, res, next);
}
