import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  isRequestAuthenticated,
  setSessionCookie,
} from './auth.js';
import {
  addDays,
  computeWeeklyReview,
  getMondayOfWeek,
  getTodayLocalISO,
} from './calculations.js';
import { createDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function getCurrentHHMM() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export async function createApp(dbOptions = {}) {
  const db = await createDatabase(dbOptions);
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, db: db.kind });
  });

  app.get('/api/auth/me', async (req, res) => {
    const authenticated = isRequestAuthenticated(req);
    const settings = await db.getSettings();
    res.json({
      authenticated,
      authDisabled: process.env.DISABLE_AUTH === 'true',
      isDefaultPassword: settings.isDefaultPassword,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { password } = req.body || {};
    const valid = await db.verifyManagerPassword(password || '');
    if (!valid) {
      return res.status(401).json({ error: 'Invalid manager password.' });
    }
    const token = createSessionToken();
    setSessionCookie(res, token);
    const settings = await db.getSettings();
    res.json({
      authenticated: true,
      isDefaultPassword: settings.isDefaultPassword,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res);
    res.json({ authenticated: false });
  });

  function requireAuth(req, res, next) {
    if (!isRequestAuthenticated(req)) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    next();
  }

  app.post('/api/auth/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    await db.changeManagerPassword(currentPassword, newPassword);
    res.json({ ok: true, isDefaultPassword: false });
  });

  // Employees
  app.get('/api/employees', requireAuth, async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const employees = await db.listEmployees({ includeInactive });
    res.json({ employees });
  });

  app.post('/api/employees', requireAuth, async (req, res) => {
    const employee = await db.createEmployee(req.body || {});
    res.status(201).json({ employee });
  });

  app.patch('/api/employees/:id', requireAuth, async (req, res) => {
    const employee = await db.updateEmployee(Number(req.params.id), req.body || {});
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });
    res.json({ employee });
  });

  app.delete('/api/employees/:id', requireAuth, async (req, res) => {
    const ok = await db.deleteEmployee(Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Employee not found.' });
    res.json({ ok: true });
  });

  // Daily Logs
  app.get('/api/logs', requireAuth, async (req, res) => {
    const logs = await db.listLogs({
      employeeId: req.query.employeeId,
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      status: req.query.status,
      search: req.query.search,
      limit: req.query.limit,
    });
    res.json({ logs });
  });

  app.post('/api/logs', requireAuth, async (req, res) => {
    const log = await db.upsertLog(req.body || {});
    res.status(201).json({ log });
  });

  app.post('/api/logs/check-in', requireAuth, async (req, res) => {
    const { employeeId, logDate, time, workDone } = req.body || {};
    if (!employeeId) return res.status(400).json({ error: 'Employee is required.' });
    const targetDate = logDate || getTodayLocalISO();
    const checkInTime = time || getCurrentHHMM();

    const existingList = await db.listLogs({
      employeeId,
      fromDate: targetDate,
      toDate: targetDate,
      limit: 1,
    });
    const existing = existingList[0];

    const log = await db.upsertLog({
      employeeId,
      logDate: targetDate,
      inTime: checkInTime,
      outTime: existing?.outTime || null,
      status: existing?.status === 'Half Day' ? 'Half Day' : 'Present',
      workDone: workDone !== undefined && workDone !== '' ? workDone : existing?.workDone || '',
    });
    res.json({ log });
  });

  app.post('/api/logs/check-out', requireAuth, async (req, res) => {
    const { employeeId, logDate, time, workDone } = req.body || {};
    if (!employeeId) return res.status(400).json({ error: 'Employee is required.' });
    const targetDate = logDate || getTodayLocalISO();
    const checkOutTime = time || getCurrentHHMM();

    const existingList = await db.listLogs({
      employeeId,
      fromDate: targetDate,
      toDate: targetDate,
      limit: 1,
    });
    const existing = existingList[0];

    const log = await db.upsertLog({
      employeeId,
      logDate: targetDate,
      inTime: existing?.inTime || null,
      outTime: checkOutTime,
      status: existing?.status || 'Present',
      workDone: workDone !== undefined && workDone !== '' ? workDone : existing?.workDone || '',
    });
    res.json({ log });
  });

  app.patch('/api/logs/:id', requireAuth, async (req, res) => {
    const log = await db.updateLogById(Number(req.params.id), req.body || {});
    if (!log) return res.status(404).json({ error: 'Daily log entry not found.' });
    res.json({ log });
  });

  app.delete('/api/logs/:id', requireAuth, async (req, res) => {
    const ok = await db.deleteLogById(Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Daily log entry not found.' });
    res.json({ ok: true });
  });

  // Weekly Review (single employee)
  app.get('/api/weekly-review', requireAuth, async (req, res) => {
    const employees = await db.listEmployees({ includeInactive: true });
    let employee = null;
    if (req.query.employeeId) {
      employee = employees.find((e) => e.id === Number(req.query.employeeId)) || null;
    } else {
      employee = employees.find((e) => e.active) || employees[0] || null;
    }

    if (!employee) {
      return res.status(404).json({ error: 'No employees found.' });
    }

    const weekStarting = getMondayOfWeek(req.query.weekStarting || getTodayLocalISO());
    const weekEnding = addDays(weekStarting, 6);
    const [logs, settings] = await Promise.all([
      db.listLogs({
        employeeId: employee.id,
        fromDate: weekStarting,
        toDate: weekEnding,
        limit: 14,
      }),
      db.getSettings(),
    ]);

    const review = computeWeeklyReview(logs, weekStarting, settings);
    res.json({
      employee,
      settings,
      ...review,
    });
  });

  // Team Weekly Overview (all active employees)
  app.get('/api/team-weekly', requireAuth, async (req, res) => {
    const weekStarting = getMondayOfWeek(req.query.weekStarting || getTodayLocalISO());
    const weekEnding = addDays(weekStarting, 6);
    const [employees, logs, settings] = await Promise.all([
      db.listEmployees({ includeInactive: false }),
      db.listLogs({ fromDate: weekStarting, toDate: weekEnding, limit: 1000 }),
      db.getSettings(),
    ]);

    const logsByEmp = new Map();
    for (const log of logs) {
      if (!logsByEmp.has(log.employeeId)) logsByEmp.set(log.employeeId, []);
      logsByEmp.get(log.employeeId).push(log);
    }

    const rows = employees.map((emp) => {
      const empLogs = logsByEmp.get(emp.id) || [];
      const review = computeWeeklyReview(empLogs, weekStarting, settings);
      return {
        employee: emp,
        days: review.days,
        summary: review.summary,
      };
    });

    res.json({
      weekStarting,
      weekEnding,
      settings,
      rows,
    });
  });

  // Office Settings
  app.get('/api/settings', requireAuth, async (req, res) => {
    const settings = await db.getSettings();
    res.json({ settings });
  });

  app.patch('/api/settings', requireAuth, async (req, res) => {
    const settings = await db.updateSettings(req.body || {});
    res.json({ settings });
  });

  // Optional sample week loader
  app.post('/api/seed-sample', requireAuth, async (req, res) => {
    const result = await db.seedSampleWeek(req.body?.weekStarting || getTodayLocalISO());
    res.json(result);
  });

  // Serve built frontend in production
  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Error handler
  app.use((err, req, res, _next) => {
    const message = err?.message || 'Internal server error';
    const isConstraint =
      /UNIQUE constraint|duplicate key/i.test(message);
    const status = isConstraint ? 409 : /Invalid|required|cannot be|must be/i.test(message) ? 400 : 500;
    res.status(status).json({
      error: isConstraint ? 'A record with this ID or date already exists.' : message,
    });
  });

  return { app, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const { app } = await createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`Attendance Tracker server listening on http://localhost:${port}`);
  });
}
