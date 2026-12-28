import mongoose, { Schema, Document, Types } from "mongoose";

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "COMPLETED"
  | "CANCELLED";

export interface IOrder extends Document {
  orderId: string; // ORD-5001
  customer?: Types.ObjectId | null;
  customerId?: string;
  visit: Types.ObjectId;
  visitId: string;
  table: Types.ObjectId;
  tableId: string;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  specialInstructions?: string;
  createdBy?: Types.ObjectId;
  confirmedAt?: Date;
  preparingAt?: Date;
  readyAt?: Date;
  servedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  prepDurationMinutes?: number;
  estimatedPrepMinutes?: number;
  isLargeOrder?: boolean;
  branchId?: string;
  branchName?: string;
  isSimulated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<IOrder>(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    customerId: { type: String, index: true },
    visit: { type: Schema.Types.ObjectId, ref: "Visit", required: true, index: true },
    visitId: { type: String, required: true, index: true },
    table: { type: Schema.Types.ObjectId, ref: "Table", required: true, index: true },
    tableId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED"],
      default: "CONFIRMED",
      index: true,
    },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    specialInstructions: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    confirmedAt: { type: Date },
    preparingAt: { type: Date },
    readyAt: { type: Date },
    servedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    prepDurationMinutes: { type: Number },
    estimatedPrepMinutes: { type: Number },
    isLargeOrder: { type: Boolean, default: false },
    branchId: { type: String, default: "BR-01", index: true },
    branchName: { type: String, default: "SmartServe Flagship" },
    isSimulated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

OrderSchema.index({ createdAt: -1 });

export const Order = mongoose.model<IOrder>("Order", OrderSchema);
