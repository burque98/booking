# Tea Lady Slot Booking

A mobile-friendly Vite + React app for booking time slots in a calendar.

- **Admin chooses which months users see** (starts with December 2026 and January 2027)
- **Admin opens and closes individual dates** (starts with December 24, 28, 29, 30 open)
- Each open date has two slots: **10:00 AM – 12:00 PM** and **2:00 PM – 4:00 PM** (Korea time)
- Users type their name to book a free slot (no double booking: the server checks atomically)
- The public sees only whether a slot is free or booked, not who booked it
- **Admin** (password-protected) sees names and can **edit** or **delete** bookings
- Slots that have already started are closed

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. Without a database, bookings are kept in memory (reset when the dev server restarts), and the admin password is `admin`.

## Deploy to Vercel (import from GitHub)

1. Push this project to GitHub (`burque98/booking`).
2. In Vercel: **Add New → Project → Import** `burque98/booking`. Vercel detects Vite on its own: just click **Deploy**.
3. Add a database: in the project go to **Storage → Create / Connect Database → Upstash (Redis)**, and connect it to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
4. Go to **Settings → Environment Variables** and add `ADMIN_PASSWORD` with a password of your choice.
5. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables are picked up.

> Without step 3, the deployed site can't save bookings reliably. Serverless functions don't keep memory between requests.

## Project structure

```
api/bookings.js     GET taken slots, POST a new booking   (public)
api/admin.js        GET all, PUT name, PATCH open/close date or show/hide month, DELETE  (needs x-admin-password)
api/_lib/           Redis storage + helpers (not deployed as routes)
shared/slots.js     Slot times and date rules, used by both API and UI
src/                React app
```

To change slot times, edit `SLOTS` in `shared/slots.js`. The starting months and dates are `DEFAULT_MONTHS` and `DEFAULT_OPEN_DATES` there; after the admin changes anything, the database is used instead.
