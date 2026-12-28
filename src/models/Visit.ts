import mongoose, { Schema, Document, Types } from "mongoose";

export type VisitStatus = "WAITING" | "SEATED" | "ORDERING" | "DINING" | "CHECKOUT" | "CLOSED" | "CANCELLED";

export interface IVisit extends Document {
  visitId: string; // VIS-20261226-001
  customer?: Types.ObjectId | null;
  customerId?: string;
  guestName?: string;
  partySize: number;
  table?: Types.ObjectId | null;
  tableId?: string;
  status: VisitStatus;
  source: "WALK_IN" | "RESERVATION" | "AI_CAMERA" | "DEMO";
  isReturning: boolean;
  arrivalTime: Date;
  seatedAt?: Date;
  closedAt?: Date;
  waitTimeMinutes?: number;
  durationMinutes?: number;
  totalBill: number;
  branchId?: string;
  branchName?: string;
  attendedById?: string;
  attendedByName?: string;
  claimedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const VisitSchema = new Schema<IVisit>(
  {
    visitId: { type: String, required: true, unique: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", default: null, index: true },
    customerId: { type: String, index: true },
    guestName: { type: String, trim: true },
    partySize: { type: Number, required: true, min: 1, max: 30, default: 2 },
    table: { type: Schema.Types.ObjectId, ref: "Table", default: null, index: true },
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
  },
  { timestamps: true }
);

export const Visit = mongoose.model<IVisit>("Visit", VisitSchema);
