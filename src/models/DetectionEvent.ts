import mongoose, { Schema, Document } from "mongoose";

export type DetectionEventType = "PERSON_ENTRY" | "PERSON_EXIT" | "GESTURE_DETECTED" | "FACE_MATCH";

export interface IDetectionEvent extends Document {
  eventType: DetectionEventType;
  trackingId?: string;
  cameraId: string;
  cameraZone?: string;
  confidence: number;
  direction?: "IN" | "OUT";
  gestureType?: string;
  matchedCustomerId?: string;
  isSimulated: boolean;
  metadata?: Record<string, unknown>;
  detectedAt: Date;
  createdAt: Date;
}

const DetectionEventSchema = new Schema<IDetectionEvent>(
  {
    eventType: {
      type: String,
      enum: ["PERSON_ENTRY", "PERSON_EXIT", "GESTURE_DETECTED", "FACE_MATCH"],
      required: true,
      index: true,
    },
    trackingId: { type: String, index: true },
    cameraId: { type: String, default: "CAM-ENTRANCE-01" },
    cameraZone: { type: String, default: "Entrance" },
    confidence: { type: Number, default: 0.9, min: 0, max: 1 },
    direction: { type: String, enum: ["IN", "OUT"] },
    gestureType: { type: String },
    matchedCustomerId: { type: String },
    isSimulated: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed },
    detectedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const DetectionEvent = mongoose.model<IDetectionEvent>(
  "DetectionEvent",
  DetectionEventSchema
);
