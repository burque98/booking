import { Redis } from '@upstash/redis';
import { DEFAULT_OPEN_DATES, DEFAULT_MONTHS } from '../../shared/slots.js';

// Vercel's Upstash Redis integration sets KV_REST_API_* (or UPSTASH_REDIS_REST_*).
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const BOOKINGS_KEY = 'bookings';
const DATES_KEY = 'openDates';
const MONTHS_KEY = 'months';
const redis = url && token ? new Redis({ url, token }) : null;

// Fallback for local development only: data is lost when the server restarts.
export const usingMemory = !redis;
const mem = globalThis.__bookingStore || (globalThis.__bookingStore = { bookings: new Map(), openDates: null, months: null });

const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

export async function getAll() {
  if (!redis) return Object.fromEntries(mem.bookings);
  const data = (await redis.hgetall(BOOKINGS_KEY)) || {};
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, parse(v)]));
}

// Returns false if the slot is already taken (atomic, no double booking).
export async function create(key, record) {
  if (!redis) {
    if (mem.bookings.has(key)) return false;
    mem.bookings.set(key, record);
    return true;
  }
  return (await redis.hsetnx(BOOKINGS_KEY, key, JSON.stringify(record))) === 1;
}

export async function update(key, record) {
  if (!redis) {
    if (!mem.bookings.has(key)) return false;
    mem.bookings.set(key, record);
    return true;
  }
  if (!(await redis.hexists(BOOKINGS_KEY, key))) return false;
  await redis.hset(BOOKINGS_KEY, { [key]: JSON.stringify(record) });
  return true;
}

export async function get(key) {
  if (!redis) return mem.bookings.get(key) || null;
  const v = await redis.hget(BOOKINGS_KEY, key);
  return v ? parse(v) : null;
}

export async function remove(key) {
  if (!redis) return mem.bookings.delete(key);
  return (await redis.hdel(BOOKINGS_KEY, key)) === 1;
}

export async function getOpenDates() {
  const v = redis ? await redis.get(DATES_KEY) : mem.openDates;
  if (v == null) return [...DEFAULT_OPEN_DATES];
  return parse(v);
}

export async function setOpenDates(dates) {
  const sorted = [...new Set(dates)].sort();
  if (redis) await redis.set(DATES_KEY, JSON.stringify(sorted));
  else mem.openDates = sorted;
  return sorted;
}

export async function getMonths() {
  const v = redis ? await redis.get(MONTHS_KEY) : mem.months;
  if (v == null) return [...DEFAULT_MONTHS];
  return parse(v);
}

export async function setMonths(months) {
  const sorted = [...new Set(months)].sort();
  if (redis) await redis.set(MONTHS_KEY, JSON.stringify(sorted));
  else mem.months = sorted;
  return sorted;
}
