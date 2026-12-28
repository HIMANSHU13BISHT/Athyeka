import mongoose, { Schema, Document } from "mongoose";

export interface IBranch extends Document {
  branchId: string; // BR-01 .. BR-05
  name: string;
  city: string;
  address: string;
  phone: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    branchId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    address: { type: String, default: "" },
    phone: { type: String, default: "" },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Branch = mongoose.model<IBranch>("Branch", BranchSchema);
