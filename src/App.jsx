import { useCallback, useEffect, useMemo, useState } from 'react';
import { SLOTS, DAYS_IN_MONTH, YEAR, MONTH_INDEX, bookingKey, isPast } from '../shared/slots.js';
import * as api from './api.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FIRST_WEEKDAY = new Date(YEAR, MONTH_INDEX, 1).getDay();
const ADMIN_KEY = 'booking-admin-pw';

function weekdayName(day) {
  return new Date(YEAR, MONTH_INDEX, day).toLocaleDateString('en-US', { weekday: 'long' });
}

export default function App() {
  const [booked, setBooked] = useState(new Set());
  const [openDays, setOpenDays] = useState([]);
  const [records, setRecords] = useState({}); // admin only: key -> { name, ... }
  const [adminPw, setAdminPw] = useState(() => sessionStorage.getItem(ADMIN_KEY) || '');
  const [selectedDay, setSelectedDay] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const isAdmin = Boolean(adminPw);

  const notify = (text, type = 'ok') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3000);
  };

  const refresh = useCallback(async () => {
    try {
      if (adminPw) {
        const { bookings, openDays } = await api.adminList(adminPw);
        setRecords(bookings);
        setOpenDays(openDays);
        setBooked(new Set(Object.keys(bookings)));
      } else {
        const { booked, openDays } = await api.fetchBooked();
        setBooked(new Set(booked));
        setOpenDays(openDays);
      }
    } catch (err) {
      if (adminPw && /password|ADMIN/.test(err.message)) logout();
      notify(err.message, 'error');
    } finally {
      setLoading(false);
      setNow(new Date());
    }
  }, [adminPw]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [refresh]);

  function logout() {
    sessionStorage.removeItem(ADMIN_KEY);
    setAdminPw('');
    setRecords({});
  }

  async function login(pw) {
    await api.adminList(pw); // throws if wrong
    sessionStorage.setItem(ADMIN_KEY, pw);
    setAdminPw(pw);
    setShowLogin(false);
    notify('Admin mode on');
  }

  const stats = useMemo(() => {
    let open = 0;
    for (const d of openDays)
      for (const s of SLOTS) if (!booked.has(bookingKey(d, s.id)) && !isPast(d, s.id, now)) open++;
    return { open, booked: booked.size };
  }, [booked, openDays, now]);

  async function toggleDay(day, open) {
    // Update the screen right away, then save.
    setOpenDays((prev) => (open ? [...prev, day].sort((a, b) => a - b) : prev.filter((d) => d !== day)));
    try {
      const res = await api.adminSetDay(adminPw, day, open);
      setOpenDays(res.openDays);
      notify(`December ${day} ${open ? 'opened' : 'closed'}`);
    } catch (err) {
      notify(err.message, 'error');
      refresh();
    }
  }

  const cells = [];
  for (let i = 0; i < FIRST_WEEKDAY; i++) cells.push(<div key={`e${i}`} className="cell empty" />);
  for (let day = 1; day <= DAYS_IN_MONTH; day++) {
    const dayOpen = openDays.includes(day);
    if (!dayOpen && !isAdmin) {
      cells.push(
        <div key={day} className="cell day off" aria-label={`December ${day}, not available`}>
          <span className="num">{day}</span>
        </div>
      );
      continue;
    }
    const allPast = SLOTS.every((s) => isPast(day, s.id, now));
    cells.push(
      <button
        key={day}
        className={`cell day ${allPast ? 'past' : ''} ${!dayOpen ? 'admin-closed' : ''} ${selectedDay === day ? 'selected' : ''}`}
        onClick={() => setSelectedDay(day)}
        aria-label={`December ${day}`}
      >
        <span className="num">{day}</span>
        {!dayOpen ? (
          <span className="closed-tag">Closed</span>
        ) : (
        <span className="pills">
          {SLOTS.map((s) => {
            const taken = booked.has(bookingKey(day, s.id));
            const past = isPast(day, s.id, now);
            const state = taken ? 'taken' : past ? 'closed' : 'free';
            return (
              <span key={s.id} className={`pill ${state}`} title={`${s.label}: ${state}`}>
                <span className="pill-text">{s.short}</span>
              </span>
            );
          })}
        </span>
        )}
        {isAdmin && (
          <span className="admin-names">
            {SLOTS.map((s) => {
              const r = records[bookingKey(day, s.id)];
              return r ? <span key={s.id}>{r.name}</span> : null;
            })}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <p className="eyebrow">Slot booking</p>
          <h1>December 2026</h1>
        </div>
        {isAdmin ? (
          <button className="btn ghost" onClick={logout}>Exit admin</button>
        ) : (
          <button className="btn ghost" onClick={() => setShowLogin(true)}>Admin</button>
        )}
      </header>

      {isAdmin && <div className="admin-banner">Admin mode: tap any day to open/close it, or to edit and delete bookings.</div>}

      <div className="summary">
        <span><b>{stats.open}</b> slots open</span>
        <span><b>{stats.booked}</b> booked</span>
        <span className="legend">
          <i className="dot free" /> Free <i className="dot taken" /> Booked <i className="dot closed" /> Closed
        </span>
      </div>

      <main className="calendar" aria-busy={loading}>
        {WEEKDAYS.map((w) => (
          <div key={w} className="weekday">{w}</div>
        ))}
        {cells}
      </main>

      <p className="foot">
        {openDays.length ? `Open days: December ${openDays.join(', ')}. ` : loading ? '' : 'No days are open right now. '}
        Slots: 10:00 AM – 12:00 PM and 2:00 PM – 4:00 PM (Korea time). Tap an open day to book.
      </p>

      {selectedDay && (
        <DaySheet
          day={selectedDay}
          booked={booked}
          records={records}
          dayOpen={openDays.includes(selectedDay)}
          onToggleDay={toggleDay}
          isAdmin={isAdmin}
          adminPw={adminPw}
          now={now}
          onClose={() => setSelectedDay(null)}
          onChanged={refresh}
          notify={notify}
        />
      )}

      {showLogin && <AdminLogin onLogin={login} onClose={() => setShowLogin(false)} />}

      {toast && <div className={`toast ${toast.type}`}>{toast.text}</div>}
    </div>
  );
}

function Sheet({ title, subtitle, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function DaySheet({ day, booked, records, dayOpen, onToggleDay, isAdmin, adminPw, now, onClose, onChanged, notify }) {
  return (
    <Sheet title={`December ${day}`} subtitle={weekdayName(day)} onClose={onClose}>
      {isAdmin && (
        <label className="day-toggle">
          <span>
            <b>Open for booking</b>
            <span className="muted small-line">{dayOpen ? 'Users can book this day.' : 'Users cannot see or book this day.'}</span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={dayOpen}
            onChange={(e) => onToggleDay(day, e.target.checked)}
          />
        </label>
      )}
      <div className="slots">
        {SLOTS.map((slot) => (
          <SlotCard
            key={slot.id}
            day={day}
            slot={slot}
            taken={booked.has(bookingKey(day, slot.id))}
            record={records[bookingKey(day, slot.id)]}
            dayOpen={dayOpen}
            past={isPast(day, slot.id, now)}
            isAdmin={isAdmin}
            adminPw={adminPw}
            onChanged={onChanged}
            notify={notify}
          />
        ))}
      </div>
    </Sheet>
  );
}

function SlotCard({ day, slot, taken, record, past, dayOpen, isAdmin, adminPw, onChanged, notify }) {
  const key = bookingKey(day, slot.id);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(record?.name || '');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(fn, success) {
    setBusy(true);
    try {
      await fn();
      notify(success);
      await onChanged();
      return true;
    } catch (err) {
      notify(err.message, 'error');
      await onChanged();
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function book(e) {
    e.preventDefault();
    if (await run(() => api.bookSlot(day, slot.id, name), `Booked Dec ${day}, ${slot.label}`)) setName('');
  }

  async function save(e) {
    e.preventDefault();
    if (await run(() => api.adminUpdate(adminPw, key, editName), 'Booking updated')) setEditing(false);
  }

  async function del() {
    await run(() => api.adminDelete(adminPw, key), 'Booking deleted');
    setConfirmDelete(false);
  }

  const status = taken ? 'Booked' : past ? 'Passed' : !dayOpen ? 'Day closed' : 'Available';
  const canBook = !taken && !past && dayOpen;

  return (
    <section className={`slot-card ${taken ? 'taken' : canBook ? 'free' : 'closed'}`}>
      <div className="slot-top">
        <h3>{slot.label}</h3>
        <span className={`badge ${taken ? 'taken' : canBook ? 'free' : 'closed'}`}>{status}</span>
      </div>

      {canBook && (
        <form className="row" onSubmit={book}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={60}
            autoComplete="name"
            required
            minLength={2}
            aria-label="Your name"
          />
          <button className="btn primary" disabled={busy || name.trim().length < 2}>
            {busy ? 'Booking…' : 'Book'}
          </button>
        </form>
      )}

      {taken && !isAdmin && <p className="muted">This slot is already taken.</p>}

      {taken && isAdmin && record && !editing && (
        <>
          <p className="booked-name">{record.name}</p>
          <p className="muted small">
            Booked {new Date(record.createdAt).toLocaleString()}
            {record.updatedAt && ` · edited ${new Date(record.updatedAt).toLocaleString()}`}
          </p>
          {confirmDelete ? (
            <div className="row">
              <span className="muted grow">Delete this booking?</span>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancel</button>
              <button className="btn danger" onClick={del} disabled={busy}>Delete</button>
            </div>
          ) : (
            <div className="row">
              <button className="btn ghost grow" onClick={() => { setEditName(record.name); setEditing(true); }}>Edit</button>
              <button className="btn danger-outline grow" onClick={() => setConfirmDelete(true)}>Delete</button>
            </div>
          )}
        </>
      )}

      {taken && isAdmin && editing && (
        <form className="row" onSubmit={save}>
          <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={60} aria-label="Name" autoFocus />
          <button type="button" className="btn ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
          <button className="btn primary" disabled={busy || editName.trim().length < 2}>Save</button>
        </form>
      )}

      {!taken && past && <p className="muted">This slot has passed.</p>}
      {!taken && !past && !dayOpen && <p className="muted">Open the day to allow booking.</p>}
    </section>
  );
}

function AdminLogin({ onLogin, onClose }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onLogin(pw);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Admin login" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Admin password" autoFocus aria-label="Admin password" />
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? 'Checking…' : 'Log in'}</button>
      </form>
    </Sheet>
  );
}
