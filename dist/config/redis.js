"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRedis = getRedis;
exports.cacheGet = cacheGet;
exports.cacheSet = cacheSet;
exports.cacheExists = cacheExists;
const ioredis_1 = __importDefault(require("ioredis"));
const env_1 = require("./env");
let redisClient = null;
let redisAvailable = false;
function getRedis() {
    if (!redisClient) {
        try {
            redisClient = new ioredis_1.default(env_1.env.redisUrl, {
                lazyConnect: true,
                maxRetriesPerRequest: 1,
                retryStrategy: () => null,
            });
            redisClient.on("ready", () => {
                redisAvailable = true;
                console.log("[Redis] Connected");
            });
            redisClient.on("error", () => {
                redisAvailable = false;
            });
            redisClient.connect().catch(() => {
                redisAvailable = false;
                console.warn("[Redis] Unavailable — falling back to in-memory event cache");
            });
        }
        catch {
            redisAvailable = false;
        }
    }
    return redisAvailable ? redisClient : null;
}
// Lightweight in-memory fallback for cooldown/dedup when Redis is not running
const memoryCache = new Map();
async function cacheGet(key) {
    const client = getRedis();
    if (client) {
        try {
            return await client.get(key);
        }
        catch {
            // fall through
        }
    }
    const entry = memoryCache.get(key);
    if (!entry)
        return null;
    if (Date.now() > entry.expiresAt) {
        memoryCache.delete(key);
        return null;
    }
    return entry.value;
}
async function cacheSet(key, value, ttlSeconds) {
    const client = getRedis();
    if (client) {
        try {
            await client.set(key, value, "EX", ttlSeconds);
            return;
        }
        catch {
            // fall through
        }
    }
    memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}
async function cacheExists(key) {
    return (await cacheGet(key)) !== null;
}
