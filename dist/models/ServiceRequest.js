"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ServiceRequest = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const ServiceRequestSchema = new mongoose_1.Schema({
    requestId: { type: String, required: true, unique: true, index: true },
    customer: { type: mongoose_1.Schema.Types.ObjectId, ref: "Customer", default: null },
    customerId: { type: String, index: true },
    visit: { type: mongoose_1.Schema.Types.ObjectId, ref: "Visit", default: null },
    visitId: { type: String },
    table: { type: mongoose_1.Schema.Types.ObjectId, ref: "Table", default: null },
    tableId: { type: String, required: true, index: true },
    gestureType: {
        type: String,
        enum: ["WAVING", "RAISED_HAND", "THUMBS_UP", "MANUAL_CALL"],
        required: true,
    },
    confidence: { type: Number, min: 0, max: 1 },
    source: {
        type: String,
        enum: ["AI_CAMERA", "DEMO", "MANUAL"],
        default: "AI_CAMERA",
    },
    status: {
        type: String,
        enum: ["PENDING", "ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED", "DISMISSED"],
        default: "PENDING",
        index: true,
    },
    assignedStaff: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", default: null },
    assignedStaffName: { type: String },
    detectedAt: { type: Date, default: Date.now, index: true },
    acknowledgedAt: { type: Date },
    completedAt: { type: Date },
    responseTimeSeconds: { type: Number },
    notes: { type: String },
}, { timestamps: true });
exports.ServiceRequest = mongoose_1.default.model("ServiceRequest", ServiceRequestSchema);
