// Shared between the browser and the API functions.

export const YEAR = 2026;
export const MONTH_INDEX = 11; // December (0-based)
export const DAYS_IN_MONTH = 31;

// Only these December days can be booked. Edit this list to open/close days.
export const AVAILABLE_DAYS = [24, 28, 29, 30];

export function isAvailableDay(day) {
  return AVAILABLE_DAYS.includes(Number(day));
}

export const SLOTS = [
  { id: 'am', label: '10:00 AM – 12:00 PM', short: '10–12', startHour: 10 },
  { id: 'pm', label: '2:00 PM – 4:00 PM', short: '2–4', startHour: 14 },
];

// Slot times are in Korea time (UTC+9).
const TZ_OFFSET_HOURS = 9;

export function dateKey(day) {
  return `${YEAR}-12-${String(day).padStart(2, '0')}`;
}

export function bookingKey(day, slotId) {
  return `${dateKey(day)}|${slotId}`;
}

export function parseBookingKey(key) {
  const m = /^2026-12-(\d{2})\|(am|pm)$/.exec(String(key || ''));
  if (!m) return null;
  const day = Number(m[1]);
  if (day < 1 || day > DAYS_IN_MONTH) return null;
  return { day, slotId: m[2] };
}

export function slotStart(day, slotId) {
  const slot = SLOTS.find((s) => s.id === slotId);
  return new Date(Date.UTC(YEAR, MONTH_INDEX, day, slot.startHour - TZ_OFFSET_HOURS));
}

export function isPast(day, slotId, now = new Date()) {
  return now >= slotStart(day, slotId);
}

export function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}
