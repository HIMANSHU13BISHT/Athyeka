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
exports.Bill = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const BillSchema = new mongoose_1.Schema({
    billId: { type: String, required: true, unique: true, index: true },
    visit: { type: mongoose_1.Schema.Types.ObjectId, ref: "Visit", required: true, index: true },
    visitId: { type: String, required: true, index: true },
    customer: { type: mongoose_1.Schema.Types.ObjectId, ref: "Customer", default: null },
    customerId: { type: String, index: true },
    customerName: { type: String },
    tableId: { type: String, required: true, index: true },
    branchId: { type: String, default: "BR-01", index: true },
    branchName: { type: String, default: "SmartServe Flagship" },
    orders: [{ type: String }],
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    tip: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paymentMethod: {
        type: String,
        enum: ["CASH", "CARD", "UPI", "PENDING"],
        default: "PENDING",
    },
    paymentStatus: {
        type: String,
        enum: ["UNPAID", "PAID", "CANCELLED"],
        default: "UNPAID",
        index: true,
    },
    paidAt: { type: Date },
    createdByName: { type: String },
}, { timestamps: true });
exports.Bill = mongoose_1.default.model("Bill", BillSchema);
