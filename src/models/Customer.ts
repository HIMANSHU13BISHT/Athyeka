import mongoose, { Schema, Document } from "mongoose";

export type ConsentStatus = "NOT_ASKED" | "GRANTED" | "REVOKED";

export interface ICustomer extends Document {
  customerId: string; // e.g., CUS-1001
  name?: string;
  phone?: string;
  email?: string;
  notes?: string;
  consentStatus: ConsentStatus;
  consentUpdatedAt?: Date;
  biometricEnrolled: boolean;
  qrCodeToken: string;
  totalVisits: number;
  totalSpending: number;
  favouriteDishes: string[];
  lastVisitDate?: Date;
  lastBranchId?: string;
  lastBranchName?: string;
  snapshotUrl?: string;
  dietaryPreferences?: string[];
  isVip: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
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
  },
  { timestamps: true }
);

export const Customer = mongoose.model<ICustomer>("Customer", CustomerSchema);
