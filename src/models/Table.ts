import mongoose, { Schema, Document, Types } from "mongoose";

export type TableStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING";

export interface ITable extends Document {
  tableId: string; // T-01 .. T-20
  name: string;
  capacity: number;
  zone: string; // Main Hall, Window, Patio, Lounge
  status: TableStatus;
  floorPosition: { x: number; y: number };
  shape: "square" | "round" | "rect";
  currentVisit?: Types.ObjectId | null;
  assignedWaiter?: Types.ObjectId | null;
  cameraZone?: string;
  branchId?: string;
  branchName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const TableSchema = new Schema<ITable>(
  {
    tableId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1, max: 20 },
    zone: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"],
      default: "AVAILABLE",
      index: true,
    },
    floorPosition: {
      x: { type: Number, required: true },
      y: { type: Number, required: true },
    },
    shape: { type: String, enum: ["square", "round", "rect"], default: "square" },
    currentVisit: { type: Schema.Types.ObjectId, ref: "Visit", default: null },
    assignedWaiter: { type: Schema.Types.ObjectId, ref: "User", default: null },
    cameraZone: { type: String },
    branchId: { type: String, default: "BR-01", index: true },
    branchName: { type: String, default: "SmartServe Flagship" },
  },
  { timestamps: true }
);

export const Table = mongoose.model<ITable>("Table", TableSchema);
