// Admin API: list all bookings with names, update a name, delete a booking,
// open/close dates (PATCH { date: 'YYYY-MM-DD', open }) and
// show/hide months (PATCH { month: 'YYYY-MM', show }).
// Protected by the ADMIN_PASSWORD environment variable.
import { getAll, get, update, remove, usingMemory, getOpenDates, setOpenDates, getMonths, setMonths } from './_lib/store.js';
import { send, readBody } from './_lib/http.js';
import { parseBookingKey, cleanName, isValidDate, isValidMonth } from '../shared/slots.js';

function checkAuth(req) {
  // Local dev without a database and without ADMIN_PASSWORD: password is "admin".
  const expected = process.env.ADMIN_PASSWORD || (usingMemory ? 'admin' : null);
  if (!expected) return 'ADMIN_PASSWORD is not set on the server.';
  if (req.headers['x-admin-password'] !== expected) return 'Wrong admin password.';
  return null;
}

export default async function handler(req, res) {
  const authError = checkAuth(req);
  if (authError) return send(res, 401, { error: authError });

  if (req.method === 'GET') {
    const [bookings, openDates, months] = await Promise.all([getAll(), getOpenDates(), getMonths()]);
    return send(res, 200, { bookings, openDates, months });
  }

  if (req.method === 'PATCH') {
    const body = await readBody(req);
    if (body.month !== undefined) {
      const month = String(body.month);
      if (!isValidMonth(month)) return send(res, 400, { error: 'Invalid month.' });
      const current = await getMonths();
      const next = body.show ? [...current, month] : current.filter((m) => m !== month);
      return send(res, 200, { months: await setMonths(next) });
    }
    const date = String(body.date || '');
    if (!isValidDate(date)) return send(res, 400, { error: 'Invalid date.' });
    const current = await getOpenDates();
    const next = body.open ? [...current, date] : current.filter((d) => d !== date);
    return send(res, 200, { openDates: await setOpenDates(next) });
  }

  if (req.method === 'PUT') {
    const body = await readBody(req);
    const name = cleanName(body.name);
    if (!parseBookingKey(body.key)) return send(res, 400, { error: 'Invalid booking.' });
    if (name.length < 2) return send(res, 400, { error: 'Name is too short.' });
    const existing = await get(body.key);
    if (!existing) return send(res, 404, { error: 'Booking not found.' });
    await update(body.key, { ...existing, name, updatedAt: new Date().toISOString() });
    return send(res, 200, { ok: true });
  }

  if (req.method === 'DELETE') {
    const key = req.query?.key;
    if (!parseBookingKey(key)) return send(res, 400, { error: 'Invalid booking.' });
    const ok = await remove(key);
    if (!ok) return send(res, 404, { error: 'Booking not found.' });
    return send(res, 200, { ok: true });
  }

  res.setHeader('Allow', 'GET, PUT, PATCH, DELETE');
  return send(res, 405, { error: 'Method not allowed' });
}
