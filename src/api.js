async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const fetchBooked = () => request('/api/bookings');

export const bookSlot = (date, slotId, name) =>
  request('/api/bookings', { method: 'POST', body: JSON.stringify({ date, slotId, name }) });

const adminHeaders = (pw) => ({ 'x-admin-password': pw });

export const adminList = (pw) => request('/api/admin', { headers: adminHeaders(pw) });

export const adminUpdate = (pw, key, name) =>
  request('/api/admin', {
    method: 'PUT',
    headers: adminHeaders(pw),
    body: JSON.stringify({ key, name }),
  });

export const adminDelete = (pw, key) =>
  request(`/api/admin?key=${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: adminHeaders(pw),
  });

export const adminSetDate = (pw, date, open) =>
  request('/api/admin', {
    method: 'PATCH',
    headers: adminHeaders(pw),
    body: JSON.stringify({ date, open }),
  });

export const adminSetMonth = (pw, month, show) =>
  request('/api/admin', {
    method: 'PATCH',
    headers: adminHeaders(pw),
    body: JSON.stringify({ month, show }),
  });
