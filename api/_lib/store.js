import { Redis } from '@upstash/redis';
import { DEFAULT_OPEN_DAYS } from '../../shared/slots.js';

// Vercel's Upstash Redis integration sets KV_REST_API_* (or UPSTASH_REDIS_REST_*).
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const KEY = 'bookings:2026-12';
const redis = url && token ? new Redis({ url, token }) : null;

// Fallback for local development only: data is lost when the server restarts.
export const usingMemory = !redis;
const mem = globalThis.__bookingMem || (globalThis.__bookingMem = new Map());

const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

export async function getAll() {
  if (!redis) return Object.fromEntries(mem);
  const data = (await redis.hgetall(KEY)) || {};
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, parse(v)]));
}

// Returns false if the slot is already taken (atomic, no double booking).
export async function create(key, record) {
  if (!redis) {
    if (mem.has(key)) return false;
    mem.set(key, record);
    return true;
  }
  return (await redis.hsetnx(KEY, key, JSON.stringify(record))) === 1;
}

export async function update(key, record) {
  if (!redis) {
    if (!mem.has(key)) return false;
    mem.set(key, record);
    return true;
  }
  if (!(await redis.hexists(KEY, key))) return false;
  await redis.hset(KEY, { [key]: JSON.stringify(record) });
  return true;
}

export async function get(key) {
  if (!redis) return mem.get(key) || null;
  const v = await redis.hget(KEY, key);
  return v ? parse(v) : null;
}

const DAYS_KEY = 'openDays:2026-12';

export async function getOpenDays() {
  const v = redis ? await redis.get(DAYS_KEY) : globalThis.__openDaysMem;
  if (v == null) return [...DEFAULT_OPEN_DAYS];
  return parse(v);
}

export async function setOpenDays(days) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (redis) await redis.set(DAYS_KEY, JSON.stringify(sorted));
  else globalThis.__openDaysMem = sorted;
  return sorted;
}

export async function remove(key) {
  if (!redis) return mem.delete(key);
  return (await redis.hdel(KEY, key)) === 1;
}
