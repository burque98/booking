// Public API: see open dates and which slots are taken, and book a free slot.
import { getAll, create, getOpenDates, getMonths } from './_lib/store.js';
import { send, readBody } from './_lib/http.js';
import { bookingKey, parseBookingKey, isPast, cleanName, monthOf } from '../shared/slots.js';

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const [all, openDates, months] = await Promise.all([getAll(), getOpenDates(), getMonths()]);
    // Users only see months the admin has turned on: which slots are taken, and by whom.
    const names = {};
    for (const [k, v] of Object.entries(all)) {
      if (months.includes(monthOf(k))) names[k] = v.name;
    }
    return send(res, 200, {
      months,
      openDates: openDates.filter((d) => months.includes(monthOf(d))),
      booked: Object.keys(names),
      names,
    });
  }

  if (req.method === 'POST') {
    const body = await readBody(req);
    const name = cleanName(body.name);
    const parsed = parseBookingKey(bookingKey(body.date, body.slotId));
    if (!parsed) return send(res, 400, { error: 'Invalid date or slot.' });
    const [openDates, months] = await Promise.all([getOpenDates(), getMonths()]);
    if (!openDates.includes(parsed.date) || !months.includes(monthOf(parsed.date))) {
      return send(res, 400, { error: 'This date is not open for booking.' });
    }
    if (name.length < 2) return send(res, 400, { error: 'Please enter your name.' });
    if (isPast(parsed.date, parsed.slotId)) {
      return send(res, 400, { error: 'This slot has already started.' });
    }
    const key = bookingKey(parsed.date, parsed.slotId);
    const ok = await create(key, { name, createdAt: new Date().toISOString() });
    if (!ok) return send(res, 409, { error: 'Sorry, someone just booked this slot.' });
    return send(res, 201, { ok: true, key });
  }

  res.setHeader('Allow', 'GET, POST');
  return send(res, 405, { error: 'Method not allowed' });
}
