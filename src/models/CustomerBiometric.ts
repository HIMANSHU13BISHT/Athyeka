import mongoose, { Schema, Document, Types } from "mongoose";

export interface ICustomerBiometric extends Document {
  customer: Types.ObjectId;
  customerId: string;
  encryptedTemplate: string; // AES-256-GCM encrypted embedding vector
  iv: string;
  authTag: string;
  modelVersion: string;
  consentTimestamp: Date;
  revokedAt?: Date;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerBiometricSchema = new Schema<ICustomerBiometric>(
  {
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true, unique: true },
    customerId: { type: String, required: true, index: true },
    encryptedTemplate: { type: String, required: true, select: false },
    iv: { type: String, required: true, select: false },
    authTag: { type: String, required: true, select: false },
    modelVersion: { type: String, default: "facenet-demo-v1" },
    consentTimestamp: { type: Date, required: true },
    revokedAt: { type: Date },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const CustomerBiometric = mongoose.model<ICustomerBiometric>(
  "CustomerBiometric",
  CustomerBiometricSchema
);
