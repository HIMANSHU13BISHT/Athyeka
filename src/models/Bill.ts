import mongoose, { Schema, Document, Types } from "mongoose";

export type PaymentStatus = "UNPAID" | "PAID" | "CANCELLED";
export type PaymentMethod = "CASH" | "CARD" | "UPI" | "PENDING";

export interface IBill extends Document {
  billId: string; // BIL-7001
  visit: Types.ObjectId;
  visitId: string;
  customer?: Types.ObjectId | null;
  customerId?: string;
  customerName?: string;
  tableId: string;
  branchId: string;
  branchName: string;
  orders: string[];
  subtotal: number;
  discount: number;
  tax: number;
  tip: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt?: Date;
  createdByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BillSchema = new Schema<IBill>(
  {
    billId: { type: String, required: true, unique: true, index: true },
    visit: { type: Schema.Types.ObjectId, ref: "Visit", required: true, index: true },
    visitId: { type: String, required: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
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
  },
  { timestamps: true }
);

export const Bill = mongoose.model<IBill>("Bill", BillSchema);
