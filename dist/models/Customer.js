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
exports.Customer = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const CustomerSchema = new mongoose_1.Schema({
    customerId: { type: String, required: true, unique: true, index: true },
    name: { type: String, trim: true },
    phone: { type: String, trim: true, index: true, sparse: true },
    email: { type: String, trim: true, lowercase: true },
    notes: { type: String },
    consentStatus: {
        type: String,
        enum: ["NOT_ASKED", "GRANTED", "REVOKED"],
        default: "NOT_ASKED",
        index: true,
    },
    consentUpdatedAt: { type: Date },
    biometricEnrolled: { type: Boolean, default: false },
    qrCodeToken: { type: String, required: true, unique: true, index: true },
    totalVisits: { type: Number, default: 0 },
    totalSpending: { type: Number, default: 0 },
    favouriteDishes: [{ type: String }],
    lastVisitDate: { type: Date, index: true },
    lastBranchId: { type: String },
    lastBranchName: { type: String },
    snapshotUrl: { type: String },
    dietaryPreferences: [{ type: String }],
    isVip: { type: Boolean, default: false },
}, { timestamps: true });
exports.Customer = mongoose_1.default.model("Customer", CustomerSchema);
