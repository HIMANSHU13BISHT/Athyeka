"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.encryptEmbedding = encryptEmbedding;
exports.decryptEmbedding = decryptEmbedding;
exports.cosineSimilarity = cosineSimilarity;
exports.euclideanDistance = euclideanDistance;
const crypto_1 = __importDefault(require("crypto"));
const env_1 = require("../config/env");
function getKey() {
    const hex = env_1.env.biometricEncryptionKey;
    if (/^[0-9a-fA-F]{64}$/.test(hex)) {
        return Buffer.from(hex, "hex");
    }
    return crypto_1.default.createHash("sha256").update(hex).digest();
}
function encryptEmbedding(embedding) {
    const iv = crypto_1.default.randomBytes(12);
    const cipher = crypto_1.default.createCipheriv("aes-256-gcm", getKey(), iv);
    const plaintext = JSON.stringify(embedding);
    let encrypted = cipher.update(plaintext, "utf8", "base64");
    encrypted += cipher.final("base64");
    const authTag = cipher.getAuthTag();
    return {
        encryptedTemplate: encrypted,
        iv: iv.toString("base64"),
        authTag: authTag.toString("base64"),
    };
}
function decryptEmbedding(encryptedTemplate, iv, authTag) {
    const decipher = crypto_1.default.createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(authTag, "base64"));
    let decrypted = decipher.update(encryptedTemplate, "base64", "utf8");
    decrypted += decipher.final("utf8");
    return JSON.parse(decrypted);
}
function cosineSimilarity(a, b) {
    if (!a.length || a.length !== b.length)
        return 0;
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        normA += a[i] * a[i];
        normB += b[i] * b[i];
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB);
    return denom === 0 ? 0 : dot / denom;
}
function euclideanDistance(a, b) {
    if (!a.length || a.length !== b.length)
        return Number.POSITIVE_INFINITY;
    let sumSq = 0;
    for (let i = 0; i < a.length; i++) {
        const diff = a[i] - b[i];
        sumSq += diff * diff;
    }
    return Math.sqrt(sumSq);
}
