# WingsLog — Wingspann Employee Attendance & Work Tracker

Web portal built from `Employee_Attendance_Work_Tracker (1).xlsx`, featuring daily check-in/check-out, automatic hours and performance scoring, Monday–Sunday weekly reviews, team overview, employee management, and configurable office rules.

## Features

- **Weekly Review**: Select any employee and Monday week start to view Monday–Sunday attendance, In/Out times, Hours Worked, Status, Work Done, and all 11 automatic summary metrics (`Days Present`, `Days Absent`, `Days on Leave`, `Late Arrivals`, `Total Hours Worked`, `Average Hours/Day`, `Days with Work Recorded`, `Attendance %`, `Hours Achieved %`, `Performance Score`, `Final Review`), plus Print and CSV export.
- **Daily Log & Mobile Quick Check-In / Check-Out**: 1-tap **Check In** and **Check Out** buttons per employee with instant timestamps, late arrival detection, quick status toggles (`Present`, `Half Day`, `Leave`, `Absent`), and searchable/filterable log history.
- **Team Overview**: Side-by-side weekly summary for all active employees.
- **Employees**: Pre-seeded with all 8 employees (`E001`–`E008`) from your Excel sheet; add, edit, archive, or remove anytime.
- **Office Settings**: Configure `Office Start Time` (default `09:30`), `Standard Hours / Day` (`8`), `Working Days / Week` (`5`), and change the Manager Passcode.

## Run Locally

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3001` in your browser.
- Default manager passcode: `admin123` (change it in **Settings** or set `ADMIN_PASSWORD`).
- Local data is saved automatically in `data/attendance.db` (SQLite, zero setup).

For development with live hot-reload:

```bash
npm run dev
```

## Host Online for Free (Render / Railway)

### Option 1: Render (Free Blueprint)
1. Push this folder to a GitHub repository.
2. In [Render](https://render.com), click **New + → Blueprint** and select your repo (`render.yaml` is already configured).
3. Enter your desired `ADMIN_PASSWORD` when prompted and deploy.
4. Render provisions both the Node web app and a free PostgreSQL database automatically (`DATABASE_URL`).

### Option 2: Railway / Any Node Host + Neon Postgres
1. Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy its `DATABASE_URL`.
2. Deploy this repo on Railway / Render / VPS with:
   - **Build Command**: `npm install --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Environment Variables**: `NODE_ENV=production`, `DATABASE_URL=<your-postgres-url>`, `SESSION_SECRET=<random-string>`, `ADMIN_PASSWORD=<your-passcode>`
