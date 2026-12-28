import mongoose, { Schema, Document } from "mongoose";

export interface IAuditLog extends Document {
  action: string; // e.g., STAFF_CLAIM_TABLE, BILL_PAID, ROLE_UPDATED, TABLE_CREATED
  entityType: string; // CUSTOMER, VISIT, ORDER, BILL, TABLE, USER, BRANCH
  entityId?: string;
  actorId?: string;
  actorName: string;
  actorRole: string;
  branchId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: String, index: true },
    actorId: { type: String },
    actorName: { type: String, default: "System" },
    actorRole: { type: String, default: "SYSTEM" },
    branchId: { type: String, index: true },
    summary: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

AuditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
