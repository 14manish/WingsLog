import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  calculateHoursWorked,
  computeWeeklyReview,
  getFinalReview,
  getMondayOfWeek,
  isLateArrival,
} from '../server/calculations.js';
import { createApp } from '../server/index.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('calculations: getMondayOfWeek snaps any day of week to Monday', () => {
  assert.equal(getMondayOfWeek('2026-11-30'), '2026-11-30'); // Monday
  assert.equal(getMondayOfWeek('2026-12-02'), '2026-11-30'); // Wednesday
  assert.equal(getMondayOfWeek('2026-12-06'), '2026-11-30'); // Sunday
  assert.equal(getMondayOfWeek('2026-11-29'), '2026-11-23'); // Prior Sunday
});

test('calculations: calculateHoursWorked and late arrival detection', () => {
  assert.equal(calculateHoursWorked('09:00', '17:30'), 8.5);
  assert.equal(calculateHoursWorked('09:15', '17:15'), 8);
  assert.equal(calculateHoursWorked('09:00', null), null);
  assert.throws(() => calculateHoursWorked('18:00', '09:00'), /earlier/i);

  assert.equal(isLateArrival('09:30', '09:30'), false);
  assert.equal(isLateArrival('09:31', '09:30'), true);
  assert.equal(isLateArrival(null, '09:30'), false);
});

test('calculations: computeWeeklyReview matches Excel summary formulas', () => {
  const settings = {
    officeStartTime: '09:30',
    standardHoursPerDay: 8,
    workingDaysPerWeek: 5,
  };
  const logs = [
    {
      id: 1,
      logDate: '2026-11-30',
      inTime: '09:15',
      outTime: '17:15',
      hoursWorked: 8,
      status: 'Present',
      workDone: 'API setup',
    },
    {
      id: 2,
      logDate: '2026-12-01',
      inTime: '09:45',
      outTime: '17:45',
      hoursWorked: 8,
      status: 'Present',
      workDone: 'Frontend UI',
    },
    {
      id: 3,
      logDate: '2026-12-02',
      inTime: '09:20',
      outTime: '13:20',
      hoursWorked: 4,
      status: 'Half Day',
      workDone: 'Testing',
    },
    {
      id: 4,
      logDate: '2026-12-03',
      inTime: null,
      outTime: null,
      hoursWorked: null,
      status: 'Leave',
      workDone: 'Medical leave',
    },
    {
      id: 5,
      logDate: '2026-12-04',
      inTime: null,
      outTime: null,
      hoursWorked: null,
      status: 'Absent',
      workDone: '',
    },
  ];

  const review = computeWeeklyReview(logs, '2026-12-02', settings);
  assert.equal(review.weekStarting, '2026-11-30');
  assert.equal(review.weekEnding, '2026-12-06');
  assert.equal(review.days.length, 7);
  assert.equal(review.days[5].status, 'No entry'); // Saturday
  assert.equal(review.days[6].status, 'No entry'); // Sunday

  assert.equal(review.summary.daysPresent, 2.5);
  assert.equal(review.summary.daysAbsent, 1);
  assert.equal(review.summary.daysOnLeave, 1);
  assert.equal(review.summary.lateArrivals, 1);
  assert.equal(review.summary.totalHoursWorked, 20);
  assert.equal(review.summary.averageHoursPerDay, 6.67);
  assert.equal(review.summary.daysWithWorkRecorded, 4);
  assert.equal(review.summary.attendancePct, 50); // 2.5 / 5
  assert.equal(review.summary.hoursAchievedPct, 50); // 20 / 40
  assert.equal(review.summary.performanceScore, 50);
  assert.equal(review.summary.finalReview, 'Average');

  assert.equal(getFinalReview(90), 'Excellent');
  assert.equal(getFinalReview(75), 'Good');
  assert.equal(getFinalReview(50), 'Average');
  assert.equal(getFinalReview(49), 'Needs Improvement');
});

test('API integration: auth, seeded employees, check-in/out, weekly review, and settings', async () => {
  const { app, db } = await createApp({
    sqlitePath: ':memory:',
    adminPassword: 'test-passcode',
  });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // Health endpoint is public
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.db, 'sqlite');

    // Protected routes require login
    const unauthRes = await fetch(`${baseUrl}/api/employees`);
    assert.equal(unauthRes.status, 401);

    // Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login sets cookie
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'test-passcode' }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    const authHeaders = {
      'Content-Type': 'application/json',
      Cookie: cookie,
    };

    // Verify 8 seeded employees
    const empRes = await fetch(`${baseUrl}/api/employees`, { headers: authHeaders });
    assert.equal(empRes.status, 200);
    const { employees } = await empRes.json();
    assert.equal(employees.length, 8);
    assert.equal(employees[0].name, 'Manish Kumar Sharma');

    // Create new employee
    const createEmpRes = await fetch(`${baseUrl}/api/employees`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ employeeCode: 'E009', name: 'Priya Nair', department: 'QA' }),
    });
    assert.equal(createEmpRes.status, 201);
    const { employee: newEmp } = await createEmpRes.json();
    assert.equal(newEmp.employeeCode, 'E009');

    // Check-in and check-out
    const inRes = await fetch(`${baseUrl}/api/logs/check-in`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: newEmp.id,
        logDate: '2026-11-30',
        time: '09:10',
        workDone: 'Regression test plan',
      }),
    });
    assert.equal(inRes.status, 200);

    const outRes = await fetch(`${baseUrl}/api/logs/check-out`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        employeeId: newEmp.id,
        logDate: '2026-11-30',
        time: '17:40',
      }),
    });
    assert.equal(outRes.status, 200);
    const { log: checkedOut } = await outRes.json();
    assert.equal(checkedOut.hoursWorked, 8.5);
    assert.equal(checkedOut.workDone, 'Regression test plan');

    // Weekly review reflects the logged day
    const reviewRes = await fetch(
      `${baseUrl}/api/weekly-review?employeeId=${newEmp.id}&weekStarting=2026-11-30`,
      { headers: authHeaders }
    );
    assert.equal(reviewRes.status, 200);
    const review = await reviewRes.json();
    assert.equal(review.summary.daysPresent, 1);
    assert.equal(review.summary.totalHoursWorked, 8.5);
    assert.equal(review.summary.lateArrivals, 0);

    // Update office start time to 09:00 so 09:10 becomes Late
    const patchSettings = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ officeStartTime: '09:00', workingDaysPerWeek: 1 }),
    });
    assert.equal(patchSettings.status, 200);

    const reviewAfterRes = await fetch(
      `${baseUrl}/api/weekly-review?employeeId=${newEmp.id}&weekStarting=2026-11-30`,
      { headers: authHeaders }
    );
    const reviewAfter = await reviewAfterRes.json();
    assert.equal(reviewAfter.summary.lateArrivals, 1);
    assert.equal(reviewAfter.summary.performanceScore, 100);
    assert.equal(reviewAfter.summary.finalReview, 'Excellent');

    // Team weekly overview returns all 9 active employees
    const teamRes = await fetch(`${baseUrl}/api/team-weekly?weekStarting=2026-11-30`, {
      headers: authHeaders,
    });
    assert.equal(teamRes.status, 200);
    const teamData = await teamRes.json();
    assert.equal(teamData.rows.length, 9);
    const empRow = teamData.rows.find((r) => r.employee.id === newEmp.id);
    assert.equal(empRow.days.length, 7);
    assert.equal(empRow.days[0].hoursWorked, 8.5);
    assert.equal(empRow.summary.finalReview, 'Excellent');
  } finally {
    await new Promise((r) => server.close(r));
    await db.close();
  }
});

test('API integration: employee passcode login, isolation, and tasks to complete', async () => {
  const { app, db } = await createApp({
    sqlitePath: ':memory:',
    adminPassword: 'mgr-secret',
  });
  const { server, baseUrl } = await startTestServer(app);

  try {
    // Public login list shows 8 active employees
    const listRes = await fetch(`${baseUrl}/api/auth/employees`);
    assert.equal(listRes.status, 200);
    const { employees: publicEmps } = await listRes.json();
    assert.equal(publicEmps.length, 8);
    const emp1 = publicEmps[0]; // E001 Manish Kumar Sharma
    const emp2 = publicEmps[1]; // E002 Lokesh Gupta

    // Wrong employee passcode rejected
    const badEmpLogin = await fetch(`${baseUrl}/api/auth/employee-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: emp1.id, password: 'wrong' }),
    });
    assert.equal(badEmpLogin.status, 401);

    // Default employee passcode (lowercase employeeCode: e001) succeeds
    const empLogin = await fetch(`${baseUrl}/api/auth/employee-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: emp1.id, password: 'e001' }),
    });
    assert.equal(empLogin.status, 200);
    const empLoginData = await empLogin.json();
    assert.equal(empLoginData.role, 'employee');
    assert.equal(empLoginData.isDefaultPassword, true);
    const empCookie = empLogin.headers.get('set-cookie').split(';')[0];
    const empHeaders = { 'Content-Type': 'application/json', Cookie: empCookie };

    // Employee cannot access manager-only endpoints
    const teamBlocked = await fetch(`${baseUrl}/api/team-weekly`, { headers: empHeaders });
    assert.equal(teamBlocked.status, 403);
    const empDirBlocked = await fetch(`${baseUrl}/api/employees`, { headers: empHeaders });
    assert.equal(empDirBlocked.status, 403);

    // Employee logs own check-in & work
    const ownIn = await fetch(`${baseUrl}/api/logs/check-in`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        employeeId: emp2.id, // Attempted spoof should be ignored/forced to emp1
        logDate: '2026-12-01',
        time: '09:15',
        workDone: 'Motor testing',
      }),
    });
    assert.equal(ownIn.status, 200);
    const { log: ownLog } = await ownIn.json();
    assert.equal(ownLog.employeeId, emp1.id);

    // Employee creates and completes tasks
    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        taskDate: '2026-12-01',
        title: 'Finish motor torque test',
        priority: 'High',
      }),
    });
    assert.equal(taskRes.status, 201);
    const { task } = await taskRes.json();
    assert.equal(task.completed, false);
    assert.equal(task.employeeId, emp1.id);

    const toggleRes = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: empHeaders,
      body: JSON.stringify({ completed: true }),
    });
    assert.equal(toggleRes.status, 200);
    const { task: updatedTask } = await toggleRes.json();
    assert.equal(updatedTask.completed, true);

    // Employee changes their own passcode
    const pwdRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({ currentPassword: 'e001', newPassword: 'my-new-pass' }),
    });
    assert.equal(pwdRes.status, 200);

    // Old default passcode no longer works; new passcode works
    const oldPassFail = await fetch(`${baseUrl}/api/auth/employee-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: emp1.id, password: 'e001' }),
    });
    assert.equal(oldPassFail.status, 401);

    const newPassOk = await fetch(`${baseUrl}/api/auth/employee-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: emp1.id, password: 'my-new-pass' }),
    });
    assert.equal(newPassOk.status, 200);
    const newPassData = await newPassOk.json();
    assert.equal(newPassData.isDefaultPassword, false);

    // Public login list reflects that emp1 now has a custom password
    const listAfterRes = await fetch(`${baseUrl}/api/auth/employees`);
    const { employees: publicAfter } = await listAfterRes.json();
    assert.equal(publicAfter.find((e) => e.id === emp1.id).hasCustomPassword, true);
    assert.equal(publicAfter.find((e) => e.id === emp2.id).hasCustomPassword, false);

    // Weekly review includes employee's tasks
    const revRes = await fetch(
      `${baseUrl}/api/weekly-review?weekStarting=2026-11-30`,
      { headers: empHeaders }
    );
    assert.equal(revRes.status, 200);
    const revData = await revRes.json();
    assert.equal(revData.employee.id, emp1.id);
    assert.equal(revData.tasks.length, 1);
    assert.equal(revData.tasks[0].completed, true);
  } finally {
    await new Promise((r) => server.close(r));
    await db.close();
  }
});
