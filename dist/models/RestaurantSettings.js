"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.RestaurantSettings = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const RestaurantSettingsSchema = new mongoose_1.Schema({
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
}, { timestamps: true });
exports.RestaurantSettings = mongoose_1.default.model("RestaurantSettings", RestaurantSettingsSchema);
