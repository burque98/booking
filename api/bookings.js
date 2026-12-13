// Public API: see open days and which slots are taken, and book a free slot.
import { getAll, create, getOpenDays } from './_lib/store.js';
import { send, readBody } from './_lib/http.js';
import { bookingKey, parseBookingKey, isPast, cleanName } from '../shared/slots.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const [all, openDays] = await Promise.all([getAll(), getOpenDays()]);
    // Names are private: the public only sees which slots are taken.
    return send(res, 200, { booked: Object.keys(all), openDays });
  }

  if (req.method === 'POST') {
    const body = await readBody(req);
    const name = cleanName(body.name);
    const parsed = parseBookingKey(bookingKey(Number(body.day), body.slotId));
    if (!parsed) return send(res, 400, { error: 'Invalid day or slot.' });
    const openDays = await getOpenDays();
    if (!openDays.includes(parsed.day)) {
      return send(res, 400, { error: 'This day is not open for booking.' });
    }
    if (name.length < 2) return send(res, 400, { error: 'Please enter your name.' });
    if (isPast(parsed.day, parsed.slotId)) {
      return send(res, 400, { error: 'This slot has already started.' });
    }
    const key = bookingKey(parsed.day, parsed.slotId);
    const ok = await create(key, { name, createdAt: new Date().toISOString() });
    if (!ok) return send(res, 409, { error: 'Sorry, someone just booked this slot.' });
    return send(res, 201, { ok: true, key });
  }

  res.setHeader('Allow', 'GET, POST');
  return send(res, 405, { error: 'Method not allowed' });
}
