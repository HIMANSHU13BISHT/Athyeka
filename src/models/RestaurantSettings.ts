import mongoose, { Schema, Document } from "mongoose";

export interface IRestaurantSettings extends Document {
  key: string;
  restaurantName: string;
  tagline: string;
  currency: string;
  currencySymbol: string;
  taxRatePercent: number;
  openingHours: string;
  address: string;
  phone: string;
  aiConfig: {
    entryLineYRatio: number;
    personConfidenceThreshold: number;
    gestureConfidenceThreshold: number;
    gestureConfirmationFrames: number;
    gestureCooldownSeconds: number;
    faceRecognitionEnabled: boolean;
    requireExplicitConsent: boolean;
    demoModeEnabled: boolean;
    activeCameraId: string;
  };
  soundAlertsEnabled: boolean;
  updatedAt: Date;
}

const RestaurantSettingsSchema = new Schema<IRestaurantSettings>(
  {
    key: { type: String, unique: true, default: "default" },
    restaurantName: { type: String, default: "Athyeka Cafe" },
    tagline: { type: String, default: "AI-Powered Hospitality Intelligence" },
    currency: { type: String, default: "USD" },
    currencySymbol: { type: String, default: "$" },
    taxRatePercent: { type: Number, default: 8.5, min: 0, max: 50 },
    openingHours: { type: String, default: "08:00 AM - 11:00 PM" },
    address: { type: String, default: "240 Innovation Avenue, Downtown" },
    phone: { type: String, default: "+1 (555) 234-8900" },
    aiConfig: {
      entryLineYRatio: { type: Number, default: 0.55, min: 0.1, max: 0.9 },
      personConfidenceThreshold: { type: Number, default: 0.55, min: 0.2, max: 0.99 },
      gestureConfidenceThreshold: { type: Number, default: 0.72, min: 0.3, max: 0.99 },
      gestureConfirmationFrames: { type: Number, default: 4, min: 1, max: 30 },
      gestureCooldownSeconds: { type: Number, default: 15, min: 3, max: 120 },
      faceRecognitionEnabled: { type: Boolean, default: true },
      requireExplicitConsent: { type: Boolean, default: true },
      demoModeEnabled: { type: Boolean, default: true },
      activeCameraId: { type: String, default: "CAM-ENTRANCE-01" },
    },
    soundAlertsEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const RestaurantSettings = mongoose.model<IRestaurantSettings>(
  "RestaurantSettings",
  RestaurantSettingsSchema
);
