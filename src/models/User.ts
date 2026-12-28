import mongoose, { Schema, Document } from "mongoose";

export type UserRole = "SUPER_ADMIN" | "RECEPTION" | "KITCHEN" | "WAITER";

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  avatarUrl?: string;
  staffCardId?: string;
  branchId?: string;
  assignedZones?: string[];
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"],
      required: true,
      index: true,
    },
    active: { type: Boolean, default: true },
    avatarUrl: { type: String },
    staffCardId: { type: String, trim: true, unique: true, sparse: true, index: true },
    branchId: { type: String, default: "BR-01", index: true },
    assignedZones: [{ type: String }],
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>("User", UserSchema);
