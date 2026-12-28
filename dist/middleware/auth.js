"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
exports.authorize = authorize;
exports.authenticateAIServiceOrUser = authenticateAIServiceOrUser;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const User_1 = require("../models/User");
async function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
        if (!token) {
            res.status(401).json({ success: false, message: "Authentication required" });
            return;
        }
        const decoded = jsonwebtoken_1.default.verify(token, env_1.env.jwtSecret);
        const user = await User_1.User.findById(decoded.id).select("_id email name role active").lean();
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
    }
    catch {
        res.status(401).json({ success: false, message: "Invalid or expired token" });
    }
}
function authorize(...allowedRoles) {
    return (req, res, next) => {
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
function authenticateAIServiceOrUser(req, res, next) {
    const apiKey = req.headers["x-ai-service-key"];
    if (apiKey && apiKey === env_1.env.aiServiceApiKey) {
        next();
        return;
    }
    authenticate(req, res, next);
}
