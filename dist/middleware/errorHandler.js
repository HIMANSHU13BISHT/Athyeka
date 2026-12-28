"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppError = void 0;
exports.errorHandler = errorHandler;
exports.asyncHandler = asyncHandler;
const zod_1 = require("zod");
const mongoose_1 = __importDefault(require("mongoose"));
class AppError extends Error {
    statusCode;
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}
exports.AppError = AppError;
function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
        res.status(err.statusCode).json({ success: false, message: err.message });
        return;
    }
    if (err instanceof zod_1.ZodError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: err.errors.map((e) => ({ path: e.path.join("."), message: e.message })),
        });
        return;
    }
    if (err instanceof mongoose_1.default.Error.ValidationError) {
        res.status(400).json({ success: false, message: err.message });
        return;
    }
    if (err.code === 11000) {
        res.status(409).json({ success: false, message: "Duplicate record already exists" });
        return;
    }
    console.error("[Error]", err);
    res.status(500).json({
        success: false,
        message: err.message || "Internal server error",
    });
}
function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}
