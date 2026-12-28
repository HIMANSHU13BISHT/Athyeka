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
exports.Visit = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const VisitSchema = new mongoose_1.Schema({
    visitId: { type: String, required: true, unique: true, index: true },
    customer: { type: mongoose_1.Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    customerId: { type: String, index: true },
    guestName: { type: String, trim: true },
    partySize: { type: Number, required: true, min: 1, max: 30, default: 2 },
    table: { type: mongoose_1.Schema.Types.ObjectId, ref: "Table", default: null, index: true },
    tableId: { type: String, index: true },
    status: {
        type: String,
        enum: ["WAITING", "SEATED", "ORDERING", "DINING", "CHECKOUT", "CLOSED", "CANCELLED"],
        default: "WAITING",
        index: true,
    },
    source: {
        type: String,
        enum: ["WALK_IN", "RESERVATION", "AI_CAMERA", "DEMO"],
        default: "WALK_IN",
    },
    isReturning: { type: Boolean, default: false },
    arrivalTime: { type: Date, default: Date.now, index: true },
    seatedAt: { type: Date },
    closedAt: { type: Date },
    waitTimeMinutes: { type: Number },
    durationMinutes: { type: Number },
    totalBill: { type: Number, default: 0 },
    branchId: { type: String, default: "BR-01", index: true },
    branchName: { type: String, default: "SmartServe Flagship" },
    attendedById: { type: String },
    attendedByName: { type: String },
    claimedAt: { type: Date },
    notes: { type: String },
}, { timestamps: true });
exports.Visit = mongoose_1.default.model("Visit", VisitSchema);
