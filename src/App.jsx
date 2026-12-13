import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SLOTS, bookingKey, isPast, daysInMonth, toDate, splitDate, monthOf, addMonths, currentMonth,
} from '../shared/slots.js';
import * as api from './api.js';

const APP_TITLE = 'Tea Lady Slot Booking';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ADMIN_KEY = 'booking-admin-pw';
const ADMIN_MONTHS_AHEAD = 18;

function monthTitle(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function monthShort(ym) {
  const [y, m] = ym.split('-').map(Number);
  const name = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short' });
  return `${name} '${String(y).slice(2)}`;
}

function fmtTime(iso) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

function dateTitle(date) {
  const { year, month, day } = splitDate(date);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

function weekdayName(date) {
  const { year, month, day } = splitDate(date);
  const weekday = new Date(year, month - 1, day).toLocaleDateString('en-US', { weekday: 'long' });
  return `${weekday}, ${year}`;
}

export default function App() {
  const [booked, setBooked] = useState(new Set());
  const [openDates, setOpenDates] = useState([]);
  const [months, setMonths] = useState([]); // months shown to users
  const [records, setRecords] = useState({}); // key -> { name, ... } (admin also gets times)
  const [adminPw, setAdminPw] = useState(() => sessionStorage.getItem(ADMIN_KEY) || '');
  const [viewMonth, setViewMonth] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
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
        const data = await api.adminList(adminPw);
        setRecords(data.bookings);
        setBooked(new Set(Object.keys(data.bookings)));
        setOpenDates(data.openDates);
        setMonths(data.months);
      } else {
        const data = await api.fetchBooked();
        setBooked(new Set(data.booked));
        setRecords(Object.fromEntries(Object.entries(data.names || {}).map(([k, name]) => [k, { name }])));
        setOpenDates(data.openDates);
        setMonths(data.months);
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

  // Months you can move between: users see the admin's chosen months (not past ones);
  // the admin can browse from this month up to 18 months ahead.
  const navMonths = useMemo(() => {
    const thisMonth = currentMonth(now);
    if (!isAdmin) return months.filter((m) => m >= thisMonth);
    const list = new Set(months.filter((m) => m >= thisMonth));
    for (let i = 0; i <= ADMIN_MONTHS_AHEAD; i++) list.add(addMonths(thisMonth, i));
    return [...list].sort();
  }, [isAdmin, months, now]);

  // Keep the visible month valid: prefer the first shown month with an open date.
  useEffect(() => {
    if (!navMonths.length) {
      setViewMonth(null);
      return;
    }
    if (viewMonth && navMonths.includes(viewMonth)) return;
    const withOpen = navMonths.find((m) => months.includes(m) && openDates.some((d) => monthOf(d) === m));
    setViewMonth(withOpen || navMonths[0]);
  }, [navMonths, openDates, months, viewMonth]);

  // Keep the selected month tab in view in the scrolling month bar.
  useEffect(() => {
    const bar = document.querySelector('.month-tabs');
    const tab = bar?.querySelector('.month-tab.active');
    if (bar && tab) bar.scrollTo({ left: tab.offsetLeft - bar.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth' });
  }, [viewMonth, navMonths.length]);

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

  async function toggleDate(date, open) {
    setOpenDates((prev) => (open ? [...prev, date].sort() : prev.filter((d) => d !== date)));
    try {
      const res = await api.adminSetDate(adminPw, date, open);
      setOpenDates(res.openDates);
      notify(`${dateTitle(date)} ${open ? 'opened' : 'closed'}`);
    } catch (err) {
      notify(err.message, 'error');
      refresh();
    }
  }

  async function toggleMonth(month, show) {
    setMonths((prev) => (show ? [...prev, month].sort() : prev.filter((m) => m !== month)));
    try {
      const res = await api.adminSetMonth(adminPw, month, show);
      setMonths(res.months);
      notify(`${monthTitle(month)} ${show ? 'shown to users' : 'hidden from users'}`);
    } catch (err) {
      notify(err.message, 'error');
      refresh();
    }
  }

  const monthShown = viewMonth ? months.includes(viewMonth) : false;
  const navIndex = navMonths.indexOf(viewMonth);

  const stats = useMemo(() => {
    let open = 0;
    let taken = 0;
    if (!viewMonth) return { open, taken };
    for (const d of openDates) {
      if (monthOf(d) !== viewMonth) continue;
      for (const s of SLOTS) {
        if (booked.has(bookingKey(d, s.id))) taken++;
        else if (!isPast(d, s.id, now)) open++;
      }
    }
    return { open, taken };
  }, [booked, openDates, viewMonth, now]);

  const cells = [];
  if (viewMonth) {
    const [y, m] = viewMonth.split('-').map(Number);
    const firstWeekday = new Date(y, m - 1, 1).getDay();
    for (let i = 0; i < firstWeekday; i++) cells.push(<div key={`e${i}`} className="cell empty" />);
    for (let day = 1; day <= daysInMonth(y, m); day++) {
      const date = toDate(y, m, day);
      const dateOpen = openDates.includes(date);
      if (!dateOpen && !isAdmin) {
        cells.push(
          <div key={date} className="cell day off" aria-label={`${dateTitle(date)}, not available`}>
            <span className="num">{day}</span>
          </div>
        );
        continue;
      }
      const allPast = SLOTS.every((s) => isPast(date, s.id, now));
      cells.push(
        <button
          key={date}
          className={`cell day ${allPast ? 'past' : ''} ${!dateOpen ? 'admin-closed' : ''} ${selectedDate === date ? 'selected' : ''}`}
          onClick={() => setSelectedDate(date)}
          aria-label={dateTitle(date)}
        >
          <span className="num">{day}</span>
          {!dateOpen ? (
            <span className="closed-tag">Closed</span>
          ) : (
            <span className="pills">
              {SLOTS.map((s) => {
                const taken = booked.has(bookingKey(date, s.id));
                const past = isPast(date, s.id, now);
                const state = taken ? 'taken' : past ? 'closed' : 'free';
                const who = records[bookingKey(date, s.id)]?.name;
                return (
                  <span key={s.id} className={`pill ${state}`} title={`${s.label}: ${who || state}`}>
                    <span className="pill-text">{s.short}{who && ` · ${who}`}</span>
                  </span>
                );
              })}
            </span>
          )}
        </button>
      );
    }
  }

  const openInMonth = viewMonth ? openDates.filter((d) => monthOf(d) === viewMonth) : [];

  return (
    <div className="app">
      <header className="top">
        <div>
          <p className="eyebrow">{APP_TITLE}</p>
          <h1>{viewMonth ? monthTitle(viewMonth) : APP_TITLE}</h1>
        </div>
        {isAdmin ? (
          <button className="btn ghost" onClick={logout}>Exit admin</button>
        ) : (
          <button className="btn ghost" onClick={() => setShowLogin(true)}>Admin</button>
        )}
      </header>

      {isAdmin && (
        <div className="admin-banner">
          Admin mode: choose which months users see, then tap a date to open or close it, or to manage bookings.
        </div>
      )}

      {viewMonth && navMonths.length > 1 && (
        <nav className="month-nav">
          <button
            className="icon-btn nav"
            onClick={() => setViewMonth(navMonths[navIndex - 1])}
            disabled={navIndex <= 0}
            aria-label="Previous month"
          >‹</button>
          <div className="month-tabs">
            {navMonths.map((m) => (
              <button
                key={m}
                className={`month-tab ${m === viewMonth ? 'active' : ''} ${isAdmin && !months.includes(m) ? 'hidden-month' : ''}`}
                onClick={() => setViewMonth(m)}
              >
                {monthShort(m)}
              </button>
            ))}
          </div>
          <button
            className="icon-btn nav"
            onClick={() => setViewMonth(navMonths[navIndex + 1])}
            disabled={navIndex >= navMonths.length - 1}
            aria-label="Next month"
          >›</button>
        </nav>
      )}

      {isAdmin && viewMonth && (
        <label className="day-toggle">
          <span>
            <b>Show {monthTitle(viewMonth)} to users</b>
            <span className="muted small-line">
              {monthShown ? 'Users can see this month and book its open dates.' : 'Hidden: users cannot see or book this month.'}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={monthShown}
            onChange={(e) => toggleMonth(viewMonth, e.target.checked)}
          />
        </label>
      )}

      {!viewMonth && !loading && (
        <div className="empty-state">No months are open for booking right now. Please check back later.</div>
      )}

      {viewMonth && (
        <>
          <div className="summary">
            <span><b>{stats.open}</b> slots open</span>
            <span><b>{stats.taken}</b> booked</span>
            <span className="legend">
              <i className="dot free" /> Free <i className="dot taken" /> Booked <i className="dot closed" /> Closed
            </span>
          </div>

          <main className={`calendar ${isAdmin && !monthShown ? 'dimmed' : ''}`} aria-busy={loading}>
            {WEEKDAYS.map((w) => (
              <div key={w} className="weekday">{w}</div>
            ))}
            {cells}
          </main>

          <p className="foot">
            {openInMonth.length
              ? `Open dates: ${openInMonth.map((d) => splitDate(d).day).join(', ')}. `
              : loading ? '' : 'No dates open this month. '}
            Slots: {SLOTS.map((s) => s.label).join(' and ')} (Korea time).
          </p>
        </>
      )}

      {selectedDate && (
        <DaySheet
          date={selectedDate}
          booked={booked}
          records={records}
          dateOpen={openDates.includes(selectedDate)}
          monthShown={months.includes(monthOf(selectedDate))}
          onToggleDate={toggleDate}
          isAdmin={isAdmin}
          adminPw={adminPw}
          now={now}
          onClose={() => setSelectedDate(null)}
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

function DaySheet({ date, booked, records, dateOpen, monthShown, onToggleDate, isAdmin, adminPw, now, onClose, onChanged, notify }) {
  return (
    <Sheet title={dateTitle(date)} subtitle={weekdayName(date)} onClose={onClose}>
      {isAdmin && (
        <label className="day-toggle">
          <span>
            <b>Open for booking</b>
            <span className="muted small-line">
              {!dateOpen
                ? 'Users cannot book this date.'
                : monthShown
                  ? 'Users can book this date.'
                  : 'Open, but this month is hidden from users.'}
            </span>
          </span>
          <input
            type="checkbox"
            className="switch"
            checked={dateOpen}
            onChange={(e) => onToggleDate(date, e.target.checked)}
          />
        </label>
      )}
      <div className="slots">
        {SLOTS.map((slot) => (
          <SlotCard
            key={slot.id}
            date={date}
            slot={slot}
            taken={booked.has(bookingKey(date, slot.id))}
            record={records[bookingKey(date, slot.id)]}
            past={isPast(date, slot.id, now)}
            dateOpen={dateOpen && (isAdmin || monthShown)}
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

function SlotCard({ date, slot, taken, record, past, dateOpen, isAdmin, adminPw, onChanged, notify }) {
  const key = bookingKey(date, slot.id);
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
    if (await run(() => api.bookSlot(date, slot.id, name), `Booked ${dateTitle(date)}, ${slot.label}`)) setName('');
  }

  async function save(e) {
    e.preventDefault();
    if (await run(() => api.adminUpdate(adminPw, key, editName), 'Booking updated')) setEditing(false);
  }

  async function del() {
    await run(() => api.adminDelete(adminPw, key), 'Booking deleted');
    setConfirmDelete(false);
  }

  const status = taken ? 'Booked' : past ? 'Passed' : !dateOpen ? 'Date closed' : 'Available';
  const canBook = !taken && !past && dateOpen;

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

      {taken && !isAdmin && (
        <>
          <p className="booked-name">{record?.name || 'Booked'}</p>
          <p className="muted">This slot is already taken.</p>
        </>
      )}

      {taken && isAdmin && record && !editing && (
        <>
          <p className="booked-name">{record.name}</p>
          <p className="muted small">
            Booked {fmtTime(record.createdAt)}
            {record.updatedAt && ` · edited ${fmtTime(record.updatedAt)}`}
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
      {!taken && !past && !dateOpen && isAdmin && <p className="muted">Open the date to allow booking.</p>}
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
