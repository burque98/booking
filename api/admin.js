// Admin API: list all bookings with names, update a name, delete a booking.
// Protected by the ADMIN_PASSWORD environment variable.
import { getAll, get, update, remove, usingMemory } from './_lib/store.js';
import { send, readBody } from './_lib/http.js';
import { parseBookingKey, cleanName } from '../shared/slots.js';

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
    return send(res, 200, { bookings: await getAll() });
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

  res.setHeader('Allow', 'GET, PUT, DELETE');
  return send(res, 405, { error: 'Method not allowed' });
}
