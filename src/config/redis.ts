import Redis from "ioredis";
import { env } from "./env";

let redisClient: Redis | null = null;
let redisAvailable = false;

export function getRedis(): Redis | null {
  if (!redisClient) {
    try {
      redisClient = new Redis(env.redisUrl, {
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
    } catch {
      redisAvailable = false;
    }
  }
  return redisAvailable ? redisClient : null;
}

// Lightweight in-memory fallback for cooldown/dedup when Redis is not running
const memoryCache = new Map<string, { value: string; expiresAt: number }>();

export async function cacheGet(key: string): Promise<string | null> {
  const client = getRedis();
  if (client) {
    try {
      return await client.get(key);
    } catch {
      // fall through
    }
  }
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

export async function cacheSet(key: string, value: string, ttlSeconds: number): Promise<void> {
  const client = getRedis();
  if (client) {
    try {
      await client.set(key, value, "EX", ttlSeconds);
      return;
    } catch {
      // fall through
    }
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

export async function cacheExists(key: string): Promise<boolean> {
  return (await cacheGet(key)) !== null;
}
