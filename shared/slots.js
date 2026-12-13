// Shared between the browser and the API functions.

// Months shown to users before the admin changes anything ('YYYY-MM').
// After that, the admin's choices are saved in the database.
export const DEFAULT_MONTHS = ['2026-12', '2027-01'];

// Dates that are open before the admin changes anything.
// After that, the admin's choices are saved in the database.
export const DEFAULT_OPEN_DATES = ['2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30'];

export const SLOTS = [
  { id: 'am', label: '10:00 AM – 12:00 PM', short: '10–12', startHour: 10 },
  { id: 'pm', label: '2:00 PM – 4:00 PM', short: '2–4', startHour: 14 },
];

// Slot times are in Korea time (UTC+9).
const TZ_OFFSET_HOURS = 9;

const pad = (n) => String(n).padStart(2, '0');

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toDate(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function splitDate(date) {
  const [y, m, d] = date.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function isValidMonth(ym) {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return false;
  const [y, m] = ym.split('-').map(Number);
  return y >= 2025 && y <= 2035 && m >= 1 && m <= 12;
}

export function isValidDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
  if (!isValidMonth(date.slice(0, 7))) return false;
  const { year, month, day } = splitDate(date);
  return day >= 1 && day <= daysInMonth(year, month);
}

export const monthOf = (date) => date.slice(0, 7);

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

// Current month in Korea time, as 'YYYY-MM'.
export function currentMonth(now = new Date()) {
  const k = new Date(now.getTime() + TZ_OFFSET_HOURS * 3600 * 1000);
  return `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}`;
}

export function bookingKey(date, slotId) {
  return `${date}|${slotId}`;
}

export function parseBookingKey(key) {
  const m = /^(\d{4}-\d{2}-\d{2})\|(am|pm)$/.exec(String(key || ''));
  if (!m || !isValidDate(m[1])) return null;
  return { date: m[1], slotId: m[2] };
}

export function slotStart(date, slotId) {
  const slot = SLOTS.find((s) => s.id === slotId);
  const { year, month, day } = splitDate(date);
  return new Date(Date.UTC(year, month - 1, day, slot.startHour - TZ_OFFSET_HOURS));
}

export function isPast(date, slotId, now = new Date()) {
  return now >= slotStart(date, slotId);
}

export function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
}
