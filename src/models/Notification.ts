import mongoose, { Schema, Document } from "mongoose";
import { UserRole } from "./User";

export type NotificationSeverity = "info" | "success" | "warning" | "urgent";

export interface INotification extends Document {
  title: string;
  message: string;
  category:
    | "CUSTOMER_ARRIVAL"
    | "RETURNING_CUSTOMER"
    | "QUEUE"
    | "TABLE_ASSIGNED"
    | "ORDER_NEW"
    | "ORDER_UPDATE"
    | "ORDER_READY"
    | "SERVICE_REQUEST"
    | "SYSTEM"
    | "AI_STATUS";
  severity: NotificationSeverity;
  targetRoles: UserRole[];
  dedupKey?: string;
  isSimulated: boolean;
  readBy: string[];
  payload?: Record<string, unknown>;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    category: { type: String, required: true, index: true },
    severity: {
      type: String,
      enum: ["info", "success", "warning", "urgent"],
      default: "info",
    },
    targetRoles: [
      {
        type: String,
        enum: ["SUPER_ADMIN", "RECEPTION", "KITCHEN", "WAITER"],
      },
    ],
    dedupKey: { type: String, index: true },
    isSimulated: { type: Boolean, default: false },
    readBy: [{ type: String }],
    payload: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

NotificationSchema.index({ createdAt: -1 });

export const Notification = mongoose.model<INotification>("Notification", NotificationSchema);
