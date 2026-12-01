import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { hashPassword, verifyPassword } from './auth.js';
import {
  calculateHoursWorked,
  VALID_STATUSES,
} from './calculations.js';

const DEFAULT_EMPLOYEES = [
  { employeeCode: 'E001', name: 'Manish Kumar Sharma', department: 'Software' },
  { employeeCode: 'E002', name: 'Lokesh Gupta', department: 'Mechanical' },
  { employeeCode: 'E003', name: 'Yash Kashyap', department: 'Electronics' },
  { employeeCode: 'E004', name: 'Arundati Shreya', department: 'Electronics' },
  { employeeCode: 'E005', name: 'Pragati Khalko', department: 'Electronics' },
  { employeeCode: 'E006', name: 'Harshit Kachaap', department: 'Electronics' },
  { employeeCode: 'E007', name: 'Somrup Naga', department: 'Mechanical' },
  { employeeCode: 'E008', name: 'Mandrita Dutta', department: 'GIS' },
];

const DEFAULT_SETTINGS = {
  officeStartTime: '09:30',
  standardHoursPerDay: '8',
  workingDaysPerWeek: '5',
};

function mapEmployee(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    employeeCode: row.employee_code,
    name: row.name,
    department: row.department || '',
    active: Boolean(Number(row.active)),
    hasCustomPassword: Boolean(row.password_hash),
    createdAt: row.created_at,
  };
}

function mapTask(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    employeeId: Number(row.employee_id),
    employeeCode: row.employee_code ?? undefined,
    employeeName: row.employee_name ?? undefined,
    taskDate: row.task_date,
    title: row.title,
    priority: row.priority || 'Normal',
    completed: Boolean(Number(row.completed)),
    completedAt: row.completed_at || null,
    createdAt: row.created_at,
  };
}

function mapLog(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    employeeId: Number(row.employee_id),
    employeeCode: row.employee_code ?? undefined,
    employeeName: row.employee_name ?? undefined,
    department: row.department ?? undefined,
    logDate: row.log_date,
    inTime: row.in_time || null,
    outTime: row.out_time || null,
    hoursWorked:
      row.hours_worked !== null && row.hours_worked !== undefined
        ? Number(row.hours_worked)
        : null,
    status: row.status,
    workDone: row.work_done || '',
    updatedAt: row.updated_at,
  };
}

async function createSqliteAdapter(dbPath) {
  const { DatabaseSync } = await import('node:sqlite');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  function toSqliteSql(sql, params) {
    // Convert $1, $2... positional placeholders to ? with ordered param array
    const ordered = [];
    const converted = sql.replace(/\$(\d+)/g, (_, idxStr) => {
      ordered.push(params[Number(idxStr) - 1]);
      return '?';
    });
    return { sql: converted, params: ordered };
  }

  return {
    kind: 'sqlite',
    async exec(sql) {
      db.exec(sql);
    },
    async query(sql, params = []) {
      const q = toSqliteSql(sql, params);
      const stmt = db.prepare(q.sql);
      if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(q.sql) || /\bRETURNING\b/i.test(q.sql)) {
        return stmt.all(...q.params);
      }
      stmt.run(...q.params);
      return [];
    },
    async close() {
      db.close();
    },
  };
}

function createPgAdapter(connectionString) {
  const useSsl =
    !connectionString.includes('localhost') &&
    !connectionString.includes('127.0.0.1') &&
    process.env.PGSSLMODE !== 'disable';

  const pool = new pg.Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  return {
    kind: 'pg',
    async exec(sql) {
      await pool.query(sql);
    },
    async query(sql, params = []) {
      const res = await pool.query(sql, params);
      return res.rows;
    },
    async close() {
      await pool.end();
    },
  };
}

export async function createDatabase(options = {}) {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  const sqlitePath =
    options.sqlitePath ?? process.env.SQLITE_PATH ?? path.resolve('data/attendance.db');

  const adapter = databaseUrl
    ? createPgAdapter(databaseUrl)
    : await createSqliteAdapter(sqlitePath);

  const idCol =
    adapter.kind === 'pg'
      ? 'SERIAL PRIMARY KEY'
      : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const floatCol = adapter.kind === 'pg' ? 'DOUBLE PRECISION' : 'REAL';

  await adapter.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id ${idCol},
      employee_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_logs (
      id ${idCol},
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      in_time TEXT,
      out_time TEXT,
      hours_worked ${floatCol},
      status TEXT NOT NULL,
      work_done TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(employee_id, log_date)
    );

    CREATE INDEX IF NOT EXISTS idx_daily_logs_date ON daily_logs(log_date);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_emp_date ON daily_logs(employee_id, log_date);

    CREATE TABLE IF NOT EXISTS employee_tasks (
      id ${idCol},
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      task_date TEXT NOT NULL,
      title TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal',
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_employee_tasks_emp_date ON employee_tasks(employee_id, task_date);

    CREATE TABLE IF NOT EXISTS office_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe migration for existing databases missing password_hash
  if (adapter.kind === 'pg') {
    await adapter.exec('ALTER TABLE employees ADD COLUMN IF NOT EXISTS password_hash TEXT;');
  } else {
    const cols = await adapter.query('PRAGMA table_info(employees)');
    if (!cols.some((c) => c.name === 'password_hash')) {
      await adapter.exec('ALTER TABLE employees ADD COLUMN password_hash TEXT;');
    }
  }

  // Seed default employees only if table is empty
  const existingEmps = await adapter.query('SELECT COUNT(*) AS cnt FROM employees');
  if (Number(existingEmps[0].cnt) === 0) {
    const now = new Date().toISOString();
    for (const emp of DEFAULT_EMPLOYEES) {
      await adapter.query(
        'INSERT INTO employees (employee_code, name, department, active, created_at) VALUES ($1, $2, $3, 1, $4)',
        [emp.employeeCode, emp.name, emp.department, now]
      );
    }
  }

  // Ensure default settings exist
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    const rows = await adapter.query('SELECT value FROM office_settings WHERE key = $1', [key]);
    if (rows.length === 0) {
      await adapter.query('INSERT INTO office_settings (key, value) VALUES ($1, $2)', [
        key,
        value,
      ]);
    }
  }

  // Ensure manager password exists
  const pwdRows = await adapter.query(
    'SELECT value FROM office_settings WHERE key = $1',
    ['managerPasswordHash']
  );
  if (pwdRows.length === 0) {
    const initialPassword = options.adminPassword || process.env.ADMIN_PASSWORD || 'admin123';
    const isDefault = !options.adminPassword && !process.env.ADMIN_PASSWORD ? 'true' : 'false';
    await adapter.query('INSERT INTO office_settings (key, value) VALUES ($1, $2)', [
      'managerPasswordHash',
      hashPassword(initialPassword),
    ]);
    await adapter.query(
      `INSERT INTO office_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      ['isDefaultPassword', isDefault]
    );
  }

  return {
    kind: adapter.kind,
    close: () => adapter.close(),

    async listEmployees({ includeInactive = false } = {}) {
      const rows = includeInactive
        ? await adapter.query('SELECT * FROM employees ORDER BY employee_code ASC, id ASC')
        : await adapter.query(
            'SELECT * FROM employees WHERE active = 1 ORDER BY employee_code ASC, id ASC'
          );
      return rows.map(mapEmployee);
    },

    async getEmployeeById(id) {
      const rows = await adapter.query('SELECT * FROM employees WHERE id = $1', [id]);
      return mapEmployee(rows[0]);
    },

    async createEmployee({ employeeCode, name, department, password }) {
      const code = String(employeeCode || '').trim().toUpperCase();
      const cleanName = String(name || '').trim();
      const cleanDept = String(department || '').trim();
      if (!code || !cleanName) {
        throw new Error('Employee ID and Employee Name are required.');
      }
      let pwdHash = null;
      if (password && String(password).trim()) {
        if (String(password).length < 4) {
          throw new Error('Employee passcode must be at least 4 characters.');
        }
        pwdHash = hashPassword(password);
      }
      const now = new Date().toISOString();
      const rows = await adapter.query(
        `INSERT INTO employees (employee_code, name, department, active, password_hash, created_at)
         VALUES ($1, $2, $3, 1, $4, $5) RETURNING *`,
        [code, cleanName, cleanDept, pwdHash, now]
      );
      return mapEmployee(rows[0]);
    },

    async updateEmployee(id, { employeeCode, name, department, active }) {
      const existing = await this.getEmployeeById(id);
      if (!existing) return null;
      const nextCode =
        employeeCode !== undefined ? String(employeeCode).trim().toUpperCase() : existing.employeeCode;
      const nextName = name !== undefined ? String(name).trim() : existing.name;
      const nextDept =
        department !== undefined ? String(department).trim() : existing.department;
      const nextActive = active !== undefined ? (active ? 1 : 0) : existing.active ? 1 : 0;

      if (!nextCode || !nextName) {
        throw new Error('Employee ID and Employee Name cannot be empty.');
      }

      const rows = await adapter.query(
        `UPDATE employees
         SET employee_code = $1, name = $2, department = $3, active = $4
         WHERE id = $5 RETURNING *`,
        [nextCode, nextName, nextDept, nextActive, id]
      );
      return mapEmployee(rows[0]);
    },

    async deleteEmployee(id) {
      const rows = await adapter.query('DELETE FROM employees WHERE id = $1 RETURNING id', [id]);
      return rows.length > 0;
    },

    async listLogs({ employeeId, fromDate, toDate, status, search, limit = 500 } = {}) {
      const clauses = [];
      const params = [];

      if (employeeId) {
        params.push(Number(employeeId));
        clauses.push(`l.employee_id = $${params.length}`);
      }
      if (fromDate) {
        params.push(fromDate);
        clauses.push(`l.log_date >= $${params.length}`);
      }
      if (toDate) {
        params.push(toDate);
        clauses.push(`l.log_date <= $${params.length}`);
      }
      if (status && status !== 'All') {
        params.push(status);
        clauses.push(`l.status = $${params.length}`);
      }
      if (search && search.trim()) {
        params.push(`%${search.trim().toLowerCase()}%`);
        clauses.push(
          `(LOWER(l.work_done) LIKE $${params.length} OR LOWER(e.name) LIKE $${params.length} OR LOWER(e.employee_code) LIKE $${params.length})`
        );
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      params.push(Math.min(Number(limit) || 500, 2000));

      const rows = await adapter.query(
        `SELECT l.*, e.employee_code, e.name AS employee_name, e.department
         FROM daily_logs l
         JOIN employees e ON e.id = l.employee_id
         ${whereSql}
         ORDER BY l.log_date DESC, e.employee_code ASC
         LIMIT $${params.length}`,
        params
      );
      return rows.map(mapLog);
    },

    async upsertLog({ employeeId, logDate, inTime, outTime, status, workDone }) {
      if (!employeeId || !logDate) {
        throw new Error('Employee and Date are required.');
      }
      const cleanStatus = status || 'Present';
      if (!VALID_STATUSES.includes(cleanStatus)) {
        throw new Error(`Invalid status "${cleanStatus}".`);
      }
      const cleanIn = inTime ? String(inTime).trim() : null;
      const cleanOut = outTime ? String(outTime).trim() : null;
      const hoursWorked = calculateHoursWorked(cleanIn, cleanOut);
      const cleanWork = String(workDone || '').trim();
      const now = new Date().toISOString();

      const rows = await adapter.query(
        `INSERT INTO daily_logs (employee_id, log_date, in_time, out_time, hours_worked, status, work_done, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (employee_id, log_date) DO UPDATE SET
           in_time = EXCLUDED.in_time,
           out_time = EXCLUDED.out_time,
           hours_worked = EXCLUDED.hours_worked,
           status = EXCLUDED.status,
           work_done = EXCLUDED.work_done,
           updated_at = EXCLUDED.updated_at
         RETURNING *`,
        [Number(employeeId), logDate, cleanIn, cleanOut, hoursWorked, cleanStatus, cleanWork, now]
      );

      const emp = await this.getEmployeeById(Number(employeeId));
      const log = mapLog(rows[0]);
      if (emp) {
        log.employeeCode = emp.employeeCode;
        log.employeeName = emp.name;
        log.department = emp.department;
      }
      return log;
    },

    async updateLogById(id, patch) {
      const existingRows = await adapter.query('SELECT * FROM daily_logs WHERE id = $1', [id]);
      if (existingRows.length === 0) return null;
      const prev = mapLog(existingRows[0]);

      const nextEmployeeId = patch.employeeId !== undefined ? Number(patch.employeeId) : prev.employeeId;
      const nextDate = patch.logDate !== undefined ? patch.logDate : prev.logDate;
      const nextIn = patch.inTime !== undefined ? (patch.inTime || null) : prev.inTime;
      const nextOut = patch.outTime !== undefined ? (patch.outTime || null) : prev.outTime;
      const nextStatus = patch.status !== undefined ? patch.status : prev.status;
      const nextWork = patch.workDone !== undefined ? String(patch.workDone || '').trim() : prev.workDone;

      if (!VALID_STATUSES.includes(nextStatus)) {
        throw new Error(`Invalid status "${nextStatus}".`);
      }

      const hoursWorked = calculateHoursWorked(nextIn, nextOut);
      const now = new Date().toISOString();

      const rows = await adapter.query(
        `UPDATE daily_logs
         SET employee_id = $1, log_date = $2, in_time = $3, out_time = $4,
             hours_worked = $5, status = $6, work_done = $7, updated_at = $8
         WHERE id = $9 RETURNING *`,
        [nextEmployeeId, nextDate, nextIn, nextOut, hoursWorked, nextStatus, nextWork, now, id]
      );
      const emp = await this.getEmployeeById(nextEmployeeId);
      const log = mapLog(rows[0]);
      if (emp) {
        log.employeeCode = emp.employeeCode;
        log.employeeName = emp.name;
        log.department = emp.department;
      }
      return log;
    },

    async deleteLogById(id) {
      const rows = await adapter.query('DELETE FROM daily_logs WHERE id = $1 RETURNING id', [id]);
      return rows.length > 0;
    },

    async getSettings() {
      const rows = await adapter.query('SELECT key, value FROM office_settings');
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      return {
        officeStartTime: map.officeStartTime || '09:30',
        standardHoursPerDay: Number(map.standardHoursPerDay ?? 8),
        workingDaysPerWeek: Number(map.workingDaysPerWeek ?? 5),
        isDefaultPassword: map.isDefaultPassword === 'true',
      };
    },

    async updateSettings({ officeStartTime, standardHoursPerDay, workingDaysPerWeek }) {
      const updates = [];
      if (officeStartTime !== undefined) {
        if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(String(officeStartTime).trim())) {
          throw new Error('Office start time must be in HH:MM (24-hour) format.');
        }
        updates.push(['officeStartTime', String(officeStartTime).trim()]);
      }
      if (standardHoursPerDay !== undefined) {
        const val = Number(standardHoursPerDay);
        if (!Number.isFinite(val) || val <= 0 || val > 24) {
          throw new Error('Standard hours per day must be between 0.5 and 24.');
        }
        updates.push(['standardHoursPerDay', String(val)]);
      }
      if (workingDaysPerWeek !== undefined) {
        const val = Number(workingDaysPerWeek);
        if (!Number.isFinite(val) || val < 1 || val > 7) {
          throw new Error('Working days per week must be between 1 and 7.');
        }
        updates.push(['workingDaysPerWeek', String(val)]);
      }

      for (const [k, v] of updates) {
        await adapter.query(
          `INSERT INTO office_settings (key, value) VALUES ($1, $2)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
          [k, v]
        );
      }
      return this.getSettings();
    },

    async verifyManagerPassword(password) {
      const rows = await adapter.query(
        'SELECT value FROM office_settings WHERE key = $1',
        ['managerPasswordHash']
      );
      if (rows.length === 0) return false;
      return verifyPassword(password, rows[0].value);
    },

    async changeManagerPassword(currentPassword, newPassword) {
      const ok = await this.verifyManagerPassword(currentPassword);
      if (!ok) {
        throw new Error('Current password is incorrect.');
      }
      if (!newPassword || String(newPassword).length < 4) {
        throw new Error('New password must be at least 4 characters.');
      }
      await adapter.query(
        `INSERT INTO office_settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        ['managerPasswordHash', hashPassword(newPassword)]
      );
      await adapter.query(
        `INSERT INTO office_settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        ['isDefaultPassword', 'false']
      );
    },

    async verifyEmployeePassword(employeeId, password) {
      const rows = await adapter.query(
        'SELECT * FROM employees WHERE id = $1 AND active = 1',
        [Number(employeeId)]
      );
      if (rows.length === 0) return null;
      const row = rows[0];
      if (row.password_hash) {
        if (!verifyPassword(password, row.password_hash)) return null;
        return { employee: mapEmployee(row), isDefaultPassword: false };
      }
      const defaultPass = String(row.employee_code || '').trim().toLowerCase();
      if (!defaultPass || String(password) !== defaultPass) return null;
      return { employee: mapEmployee(row), isDefaultPassword: true };
    },

    async setEmployeePassword(employeeId, newPassword) {
      const existing = await this.getEmployeeById(Number(employeeId));
      if (!existing) throw new Error('Employee not found.');
      if (!newPassword || String(newPassword).length < 4) {
        throw new Error('Passcode must be at least 4 characters.');
      }
      await adapter.query(
        'UPDATE employees SET password_hash = $1 WHERE id = $2',
        [hashPassword(newPassword), Number(employeeId)]
      );
      return this.getEmployeeById(Number(employeeId));
    },

    async changeEmployeePassword(employeeId, currentPassword, newPassword) {
      const verified = await this.verifyEmployeePassword(employeeId, currentPassword);
      if (!verified) {
        throw new Error('Current passcode is incorrect.');
      }
      return this.setEmployeePassword(employeeId, newPassword);
    },

    async listTasks({ employeeId, fromDate, toDate, taskDate } = {}) {
      const clauses = [];
      const params = [];

      if (employeeId) {
        params.push(Number(employeeId));
        clauses.push(`t.employee_id = $${params.length}`);
      }
      if (taskDate) {
        params.push(taskDate);
        clauses.push(`t.task_date = $${params.length}`);
      }
      if (fromDate) {
        params.push(fromDate);
        clauses.push(`t.task_date >= $${params.length}`);
      }
      if (toDate) {
        params.push(toDate);
        clauses.push(`t.task_date <= $${params.length}`);
      }

      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
      const rows = await adapter.query(
        `SELECT t.*, e.employee_code, e.name AS employee_name
         FROM employee_tasks t
         JOIN employees e ON e.id = t.employee_id
         ${whereSql}
         ORDER BY t.completed ASC, t.task_date DESC, t.id DESC`,
        params
      );
      return rows.map(mapTask);
    },

    async getTaskById(id) {
      const rows = await adapter.query('SELECT * FROM employee_tasks WHERE id = $1', [Number(id)]);
      return mapTask(rows[0]);
    },

    async createTask({ employeeId, taskDate, title, priority = 'Normal' }) {
      const cleanTitle = String(title || '').trim();
      if (!employeeId || !taskDate || !cleanTitle) {
        throw new Error('Task description and date are required.');
      }
      const cleanPriority = priority === 'High' ? 'High' : 'Normal';
      const now = new Date().toISOString();
      const rows = await adapter.query(
        `INSERT INTO employee_tasks (employee_id, task_date, title, priority, completed, created_at)
         VALUES ($1, $2, $3, $4, 0, $5) RETURNING *`,
        [Number(employeeId), taskDate, cleanTitle, cleanPriority, now]
      );
      return mapTask(rows[0]);
    },

    async updateTask(id, patch) {
      const existing = await this.getTaskById(Number(id));
      if (!existing) return null;

      const nextTitle =
        patch.title !== undefined ? String(patch.title || '').trim() : existing.title;
      if (!nextTitle) throw new Error('Task description cannot be empty.');

      const nextPriority =
        patch.priority !== undefined
          ? patch.priority === 'High'
            ? 'High'
            : 'Normal'
          : existing.priority;
      const nextDate = patch.taskDate !== undefined ? patch.taskDate : existing.taskDate;
      const nextCompleted =
        patch.completed !== undefined ? Boolean(patch.completed) : existing.completed;
      const nextCompletedAt =
        patch.completed !== undefined
          ? nextCompleted
            ? new Date().toISOString()
            : null
          : existing.completedAt;

      const rows = await adapter.query(
        `UPDATE employee_tasks
         SET title = $1, priority = $2, task_date = $3, completed = $4, completed_at = $5
         WHERE id = $6 RETURNING *`,
        [nextTitle, nextPriority, nextDate, nextCompleted ? 1 : 0, nextCompletedAt, Number(id)]
      );
      return mapTask(rows[0]);
    },

    async deleteTask(id) {
      const rows = await adapter.query('DELETE FROM employee_tasks WHERE id = $1 RETURNING id', [
        Number(id),
      ]);
      return rows.length > 0;
    },
  };
}
