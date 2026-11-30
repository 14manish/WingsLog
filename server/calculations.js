export const VALID_STATUSES = ['Present', 'Absent', 'Half Day', 'Leave'];

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * Parse YYYY-MM-DD into a UTC Date at midnight to avoid local DST/timezone shifts.
 */
export function parseISODate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid date format "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return dt;
}

export function formatISODate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, days) {
  const dt = parseISODate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatISODate(dt);
}

/**
 * Return Monday (YYYY-MM-DD) for the week containing the given dateStr (or today).
 */
export function getMondayOfWeek(dateStr) {
  const dt = dateStr ? parseISODate(dateStr) : (() => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  })();
  const dayOfWeek = dt.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return formatISODate(dt);
}

export function getTodayLocalISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parse "HH:MM" (24-hour) into minutes since midnight. Returns null if empty/null.
 */
export function parseTimeToMinutes(timeStr) {
  if (timeStr === null || timeStr === undefined || timeStr === '') return null;
  if (typeof timeStr !== 'string' || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(timeStr.trim())) {
    throw new Error(`Invalid time format "${timeStr}". Expected HH:MM (24-hour).`);
  }
  const [h, m] = timeStr.trim().split(':').map(Number);
  return h * 60 + m;
}

/**
 * Calculate hours worked rounded to 2 decimal places: ROUND((Out - In) * 24, 2).
 */
export function calculateHoursWorked(inTime, outTime) {
  const inMin = parseTimeToMinutes(inTime);
  const outMin = parseTimeToMinutes(outTime);
  if (inMin === null || outMin === null) return null;
  if (outMin < inMin) {
    throw new Error('Out Time cannot be earlier than In Time.');
  }
  return Math.round(((outMin - inMin) / 60) * 100) / 100;
}

export function isLateArrival(inTime, officeStartTime) {
  const inMin = parseTimeToMinutes(inTime);
  const startMin = parseTimeToMinutes(officeStartTime);
  if (inMin === null || startMin === null) return false;
  return inMin > startMin;
}

export function getFinalReview(score) {
  if (score >= 90) return 'Excellent';
  if (score >= 75) return 'Good';
  if (score >= 50) return 'Average';
  return 'Needs Improvement';
}

export function getWeekDates(weekStartingMonday) {
  const monday = getMondayOfWeek(weekStartingMonday);
  return DAY_NAMES.map((dayName, idx) => ({
    date: addDays(monday, idx),
    day: dayName,
  }));
}

/**
 * Compute full Mon-Sun daily rows and weekly summary metrics matching the Excel formulas.
 */
export function computeWeeklyReview(logs, weekStarting, settings) {
  const monday = getMondayOfWeek(weekStarting);
  const officeStartTime = settings?.officeStartTime || '09:30';
  const standardHoursPerDay = Number(settings?.standardHoursPerDay ?? 8);
  const workingDaysPerWeek = Number(settings?.workingDaysPerWeek ?? 5);

  const logsByDate = new Map();
  for (const log of logs) {
    logsByDate.set(log.logDate, log);
  }

  const weekDates = getWeekDates(monday);
  const days = weekDates.map(({ date, day }) => {
    const entry = logsByDate.get(date);
    if (!entry) {
      return {
        date,
        day,
        id: null,
        inTime: null,
        outTime: null,
        hoursWorked: null,
        status: 'No entry',
        workDone: '',
        isLate: false,
      };
    }

    const hoursWorked =
      entry.hoursWorked !== null && entry.hoursWorked !== undefined
        ? Number(entry.hoursWorked)
        : calculateHoursWorked(entry.inTime, entry.outTime);

    return {
      date,
      day,
      id: entry.id ?? null,
      inTime: entry.inTime || null,
      outTime: entry.outTime || null,
      hoursWorked,
      status: entry.status || 'No entry',
      workDone: entry.workDone || '',
      isLate: isLateArrival(entry.inTime, officeStartTime),
    };
  });

  let presentCount = 0;
  let halfDayCount = 0;
  let daysAbsent = 0;
  let daysOnLeave = 0;
  let lateArrivals = 0;
  let totalHoursWorked = 0;
  let daysWithNumericHours = 0;
  let daysWithWorkRecorded = 0;

  for (const d of days) {
    if (d.status === 'Present') presentCount += 1;
    else if (d.status === 'Half Day') halfDayCount += 1;
    else if (d.status === 'Absent') daysAbsent += 1;
    else if (d.status === 'Leave') daysOnLeave += 1;

    if (d.isLate) lateArrivals += 1;
    if (typeof d.hoursWorked === 'number' && !Number.isNaN(d.hoursWorked)) {
      totalHoursWorked += d.hoursWorked;
      daysWithNumericHours += 1;
    }
    if (d.workDone && d.workDone.trim().length > 0) {
      daysWithWorkRecorded += 1;
    }
  }

  const daysPresent = Math.round((presentCount + 0.5 * halfDayCount) * 100) / 100;
  totalHoursWorked = Math.round(totalHoursWorked * 100) / 100;
  const averageHoursPerDay =
    daysWithNumericHours === 0
      ? 0
      : Math.round((totalHoursWorked / daysWithNumericHours) * 100) / 100;

  const attendanceRatio =
    workingDaysPerWeek <= 0 ? 0 : Math.min(1, daysPresent / workingDaysPerWeek);
  const expectedWeeklyHours = standardHoursPerDay * workingDaysPerWeek;
  const hoursAchievedRatio =
    expectedWeeklyHours <= 0 ? 0 : Math.min(1, totalHoursWorked / expectedWeeklyHours);

  const attendancePct = Math.round(attendanceRatio * 1000) / 10;
  const hoursAchievedPct = Math.round(hoursAchievedRatio * 1000) / 10;
  const performanceScore = Math.round((attendanceRatio * 0.5 + hoursAchievedRatio * 0.5) * 100);
  const finalReview = getFinalReview(performanceScore);

  return {
    weekStarting: monday,
    weekEnding: addDays(monday, 6),
    days,
    summary: {
      daysPresent,
      daysAbsent,
      daysOnLeave,
      lateArrivals,
      totalHoursWorked,
      averageHoursPerDay,
      daysWithWorkRecorded,
      attendancePct,
      hoursAchievedPct,
      expectedWeeklyHours: Math.round(expectedWeeklyHours * 100) / 100,
      performanceScore,
      finalReview,
    },
  };
}
