import mongoose, { Schema, Document, Types } from "mongoose";

export type GestureType = "WAVING" | "RAISED_HAND" | "THUMBS_UP" | "MANUAL_CALL";
export type ServiceRequestStatus = "PENDING" | "ACKNOWLEDGED" | "IN_PROGRESS" | "COMPLETED" | "DISMISSED";

export interface IServiceRequest extends Document {
  requestId: string; // REQ-3001
  customer?: Types.ObjectId | null;
  customerId?: string;
  visit?: Types.ObjectId | null;
  visitId?: string;
  table?: Types.ObjectId | null;
  tableId: string;
  gestureType: GestureType;
  confidence?: number;
  source: "AI_CAMERA" | "DEMO" | "MANUAL";
  status: ServiceRequestStatus;
  assignedStaff?: Types.ObjectId | null;
  assignedStaffName?: string;
  detectedAt: Date;
  acknowledgedAt?: Date;
  completedAt?: Date;
  responseTimeSeconds?: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceRequestSchema = new Schema<IServiceRequest>(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null },
    customerId: { type: String, index: true },
    visit: { type: Schema.Types.ObjectId, ref: "Visit", default: null },
    visitId: { type: String },
    table: { type: Schema.Types.ObjectId, ref: "Table", default: null },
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
    assignedStaff: { type: Schema.Types.ObjectId, ref: "User", default: null },
    assignedStaffName: { type: String },
    detectedAt: { type: Date, default: Date.now, index: true },
    acknowledgedAt: { type: Date },
    completedAt: { type: Date },
    responseTimeSeconds: { type: Number },
    notes: { type: String },
  },
  { timestamps: true }
);

export const ServiceRequest = mongoose.model<IServiceRequest>(
  "ServiceRequest",
  ServiceRequestSchema
);
