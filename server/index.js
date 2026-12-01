import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  getRequestSession,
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

  // Public list of active employees for the employee login selector
  app.get('/api/auth/employees', async (req, res) => {
    const employees = await db.listEmployees({ includeInactive: false });
    res.json({
      employees: employees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        name: e.name,
        department: e.department,
        hasCustomPassword: Boolean(e.hasCustomPassword),
      })),
    });
  });

  app.get('/api/auth/me', async (req, res) => {
    const session = getRequestSession(req);
    const settings = await db.getSettings();

    if (!session) {
      return res.json({
        authenticated: false,
        role: null,
        employee: null,
        authDisabled: process.env.DISABLE_AUTH === 'true',
        isDefaultPassword: settings.isDefaultPassword,
      });
    }

    if (session.role === 'employee') {
      const emp = await db.getEmployeeById(session.employeeId);
      if (!emp || !emp.active) {
        clearSessionCookie(res);
        return res.json({
          authenticated: false,
          role: null,
          employee: null,
          authDisabled: process.env.DISABLE_AUTH === 'true',
          isDefaultPassword: false,
        });
      }
      return res.json({
        authenticated: true,
        role: 'employee',
        employee: emp,
        authDisabled: process.env.DISABLE_AUTH === 'true',
        isDefaultPassword: !emp.hasCustomPassword,
      });
    }

    res.json({
      authenticated: true,
      role: 'manager',
      employee: null,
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
    const token = createSessionToken({ role: 'manager' });
    setSessionCookie(res, token);
    const settings = await db.getSettings();
    res.json({
      authenticated: true,
      role: 'manager',
      employee: null,
      isDefaultPassword: settings.isDefaultPassword,
    });
  });

  app.post('/api/auth/employee-login', async (req, res) => {
    const { employeeId, password } = req.body || {};
    if (!employeeId) {
      return res.status(400).json({ error: 'Please select your name.' });
    }
    const result = await db.verifyEmployeePassword(employeeId, password || '');
    if (!result) {
      return res.status(401).json({ error: 'Invalid employee passcode.' });
    }
    const token = createSessionToken({ role: 'employee', employeeId: result.employee.id });
    setSessionCookie(res, token);
    res.json({
      authenticated: true,
      role: 'employee',
      employee: result.employee,
      isDefaultPassword: result.isDefaultPassword,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res);
    res.json({ authenticated: false, role: null, employee: null });
  });

  function requireAuth(req, res, next) {
    const session = getRequestSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.session = session;
    next();
  }

  function requireManager(req, res, next) {
    const session = getRequestSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (session.role !== 'manager') {
      return res.status(403).json({ error: 'Manager access required.' });
    }
    req.session = session;
    next();
  }

  app.post('/api/auth/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (req.session.role === 'employee') {
      await db.changeEmployeePassword(req.session.employeeId, currentPassword, newPassword);
      return res.json({ ok: true, isDefaultPassword: false });
    }
    await db.changeManagerPassword(currentPassword, newPassword);
    res.json({ ok: true, isDefaultPassword: false });
  });

  // Employees (Manager only)
  app.get('/api/employees', requireManager, async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const employees = await db.listEmployees({ includeInactive });
    res.json({ employees });
  });

  app.post('/api/employees', requireManager, async (req, res) => {
    const employee = await db.createEmployee(req.body || {});
    res.status(201).json({ employee });
  });

  app.patch('/api/employees/:id', requireManager, async (req, res) => {
    const employee = await db.updateEmployee(Number(req.params.id), req.body || {});
    if (!employee) return res.status(404).json({ error: 'Employee not found.' });
    res.json({ employee });
  });

  app.post('/api/employees/:id/password', requireManager, async (req, res) => {
    const employee = await db.setEmployeePassword(
      Number(req.params.id),
      req.body?.password || ''
    );
    res.json({ employee });
  });

  app.delete('/api/employees/:id', requireManager, async (req, res) => {
    const ok = await db.deleteEmployee(Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'Employee not found.' });
    res.json({ ok: true });
  });

  // Daily Logs (Employee sees/edits only their own; Manager sees/edits all)
  app.get('/api/logs', requireAuth, async (req, res) => {
    const scopedEmployeeId =
      req.session.role === 'employee' ? req.session.employeeId : req.query.employeeId;
    const logs = await db.listLogs({
      employeeId: scopedEmployeeId,
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      status: req.query.status,
      search: req.query.search,
      limit: req.query.limit,
    });
    res.json({ logs });
  });

  app.post('/api/logs', requireAuth, async (req, res) => {
    const payload = { ...(req.body || {}) };
    if (req.session.role === 'employee') {
      payload.employeeId = req.session.employeeId;
    }
    const log = await db.upsertLog(payload);
    res.status(201).json({ log });
  });

  app.post('/api/logs/check-in', requireAuth, async (req, res) => {
    const { logDate, time, workDone } = req.body || {};
    const employeeId =
      req.session.role === 'employee' ? req.session.employeeId : req.body?.employeeId;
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
    const { logDate, time, workDone } = req.body || {};
    const employeeId =
      req.session.role === 'employee' ? req.session.employeeId : req.body?.employeeId;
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
    const id = Number(req.params.id);
    if (req.session.role === 'employee') {
      const ownLogs = await db.listLogs({ employeeId: req.session.employeeId, limit: 2000 });
      if (!ownLogs.some((l) => l.id === id)) {
        return res.status(403).json({ error: 'You can only edit your own attendance logs.' });
      }
    }
    const patch = { ...(req.body || {}) };
    if (req.session.role === 'employee') {
      patch.employeeId = req.session.employeeId;
    }
    const log = await db.updateLogById(id, patch);
    if (!log) return res.status(404).json({ error: 'Daily log entry not found.' });
    res.json({ log });
  });

  app.delete('/api/logs/:id', requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (req.session.role === 'employee') {
      const ownLogs = await db.listLogs({ employeeId: req.session.employeeId, limit: 2000 });
      if (!ownLogs.some((l) => l.id === id)) {
        return res.status(403).json({ error: 'You can only delete your own attendance logs.' });
      }
    }
    const ok = await db.deleteLogById(id);
    if (!ok) return res.status(404).json({ error: 'Daily log entry not found.' });
    res.json({ ok: true });
  });

  // Employee Tasks ("tasks to complete")
  app.get('/api/tasks', requireAuth, async (req, res) => {
    const employeeId =
      req.session.role === 'employee' ? req.session.employeeId : req.query.employeeId;
    const tasks = await db.listTasks({
      employeeId,
      taskDate: req.query.taskDate,
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
    });
    res.json({ tasks });
  });

  app.post('/api/tasks', requireAuth, async (req, res) => {
    const employeeId =
      req.session.role === 'employee' ? req.session.employeeId : req.body?.employeeId;
    const task = await db.createTask({
      employeeId,
      taskDate: req.body?.taskDate || getTodayLocalISO(),
      title: req.body?.title,
      priority: req.body?.priority,
    });
    res.status(201).json({ task });
  });

  app.patch('/api/tasks/:id', requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.getTaskById(id);
    if (!existing) return res.status(404).json({ error: 'Task not found.' });
    if (req.session.role === 'employee' && existing.employeeId !== req.session.employeeId) {
      return res.status(403).json({ error: 'You can only update your own tasks.' });
    }
    const task = await db.updateTask(id, req.body || {});
    res.json({ task });
  });

  app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.getTaskById(id);
    if (!existing) return res.status(404).json({ error: 'Task not found.' });
    if (req.session.role === 'employee' && existing.employeeId !== req.session.employeeId) {
      return res.status(403).json({ error: 'You can only delete your own tasks.' });
    }
    await db.deleteTask(id);
    res.json({ ok: true });
  });

  // Weekly Review (single employee; Employee role is locked to their own ID)
  app.get('/api/weekly-review', requireAuth, async (req, res) => {
    let employee = null;
    if (req.session.role === 'employee') {
      employee = await db.getEmployeeById(req.session.employeeId);
    } else {
      const employees = await db.listEmployees({ includeInactive: true });
      if (req.query.employeeId) {
        employee = employees.find((e) => e.id === Number(req.query.employeeId)) || null;
      } else {
        employee = employees.find((e) => e.active) || employees[0] || null;
      }
    }

    if (!employee) {
      return res.status(404).json({ error: 'No employees found.' });
    }

    const weekStarting = getMondayOfWeek(req.query.weekStarting || getTodayLocalISO());
    const weekEnding = addDays(weekStarting, 6);
    const [logs, tasks, settings] = await Promise.all([
      db.listLogs({
        employeeId: employee.id,
        fromDate: weekStarting,
        toDate: weekEnding,
        limit: 14,
      }),
      db.listTasks({
        employeeId: employee.id,
        fromDate: weekStarting,
        toDate: weekEnding,
      }),
      db.getSettings(),
    ]);

    const review = computeWeeklyReview(logs, weekStarting, settings);
    res.json({
      employee,
      settings,
      tasks,
      ...review,
    });
  });

  // Team Weekly Overview (Manager only)
  app.get('/api/team-weekly', requireManager, async (req, res) => {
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

  // Office Settings (read for all logged-in users, update for Manager only)
  app.get('/api/settings', requireAuth, async (req, res) => {
    const settings = await db.getSettings();
    res.json({ settings });
  });

  app.patch('/api/settings', requireManager, async (req, res) => {
    const settings = await db.updateSettings(req.body || {});
    res.json({ settings });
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
    const status = isConstraint ? 409 : /Invalid|required|cannot be|must be|incorrect/i.test(message) ? 400 : 500;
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
