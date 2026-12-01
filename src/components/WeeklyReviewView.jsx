import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  Edit3,
  Plus,
  Printer,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '../api.js';
import {
  addDays,
  downloadCSV,
  formatReadableDate,
  formatTime12h,
  getMondayOfWeek,
  getTodayISO,
  reviewBadgeClass,
  statusBadgeClass,
} from '../utils/date.js';
import LogEntryModal from './LogEntryModal.jsx';
import AllEmployeesPrintModal from './AllEmployeesPrintModal.jsx';

export default function WeeklyReviewView({
  employees,
  selectedEmployeeId,
  onSelectEmployee,
  weekStarting,
  onChangeWeek,
  lockedEmployee = null,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalState, setModalState] = useState({ open: false, initialData: null });
  const [printAllOpen, setPrintAllOpen] = useState(false);

  const loadReview = useCallback(async () => {
    if (!selectedEmployeeId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.getWeeklyReview(selectedEmployeeId, weekStarting);
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load weekly review.');
    } finally {
      setLoading(false);
    }
  }, [selectedEmployeeId, weekStarting]);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  function handleExportCSV() {
    if (!data) return;
    const headers = ['Date', 'Day', 'In Time', 'Out Time', 'Hours Worked', 'Status', 'Late', 'Work Done'];
    const rows = data.days.map((d) => [
      d.date,
      d.day,
      d.inTime || '',
      d.outTime || '',
      d.hoursWorked !== null ? d.hoursWorked.toFixed(2) : '',
      d.status,
      d.isLate ? 'Yes' : 'No',
      d.workDone || '',
    ]);
    rows.push([]);
    rows.push(['SUMMARY METRIC', 'VALUE']);
    rows.push(['Employee', `${data.employee.employeeCode} - ${data.employee.name}`]);
    rows.push(['Week Starting', data.weekStarting]);
    rows.push(['Days Present', data.summary.daysPresent]);
    rows.push(['Days Absent', data.summary.daysAbsent]);
    rows.push(['Days on Leave', data.summary.daysOnLeave]);
    rows.push(['Late Arrivals', data.summary.lateArrivals]);
    rows.push(['Total Hours Worked', data.summary.totalHoursWorked]);
    rows.push(['Average Hours / Day', data.summary.averageHoursPerDay]);
    rows.push(['Days with Work Recorded', data.summary.daysWithWorkRecorded]);
    rows.push(['Attendance %', `${data.summary.attendancePct}%`]);
    rows.push(['Hours Achieved %', `${data.summary.hoursAchievedPct}%`]);
    rows.push(['Performance Score', data.summary.performanceScore]);
    rows.push(['Final Review', data.summary.finalReview]);

    const safeName = data.employee.name.replace(/\s+/g, '_');
    downloadCSV(`Weekly_Review_${safeName}_${data.weekStarting}.csv`, headers, rows);
  }

  const summary = data?.summary;
  const settings = data?.settings;
  const tasks = data?.tasks || [];
  const completedTasksCount = tasks.filter((t) => t.completed).length;

  return (
    <>
      <div className={printAllOpen ? 'no-print' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Controls Bar */}
        <div className="card no-print">
          <div className="card-body controls-bar" style={{ justifyContent: 'space-between' }}>
            <div className="controls-bar" style={{ flex: 1 }}>
              {!lockedEmployee && (
                <div className="field-group" style={{ minWidth: 230, flex: '1 1 230px', maxWidth: 320 }}>
                  <label className="field-label" htmlFor="weekly-employee-select">
                    Select Employee
                  </label>
                  <select
                    id="weekly-employee-select"
                    className="select"
                    value={selectedEmployeeId || ''}
                    onChange={(e) => onSelectEmployee(Number(e.target.value))}
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employeeCode} — {emp.name} ({emp.department || 'General'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

            <div className="field-group" style={{ minWidth: 260 }}>
              <label className="field-label" htmlFor="weekly-monday-input">
                Week Starting (Monday)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onChangeWeek(addDays(weekStarting, -7))}
                  title="Previous Week"
                >
                  <ChevronLeft size={16} />
                </button>
                <input
                  id="weekly-monday-input"
                  type="date"
                  className="input"
                  value={weekStarting}
                  onChange={(e) => {
                    if (e.target.value) onChangeWeek(getMondayOfWeek(e.target.value));
                  }}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onChangeWeek(addDays(weekStarting, 7))}
                  title="Next Week"
                >
                  <ChevronRight size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onChangeWeek(getMondayOfWeek(getTodayISO()))}
                >
                  This Week
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV} disabled={!data}>
              <Download size={15} />
              Export CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()} disabled={!data}>
              <Printer size={15} />
              Print Report
            </button>
            {!lockedEmployee && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setPrintAllOpen(true)}>
                <Users size={15} />
                Print All Employees
              </button>
            )}
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading && !data ? (
        <div className="card">
          <div className="card-body" style={{ color: 'var(--text-subtle)' }}>
            Loading weekly review...
          </div>
        </div>
      ) : data ? (
        <>
          {/* Print Header */}
          <div className="card" style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>
                {data.employee.name}{' '}
                <span style={{ fontWeight: 500, color: 'var(--text-subtle)', fontSize: 14 }}>
                  ({data.employee.employeeCode} · {data.employee.department || 'General'})
                </span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-subtle)', marginTop: 2 }}>
                Week: {formatReadableDate(data.weekStarting)} – {formatReadableDate(data.weekEnding)} (Monday to Sunday)
              </div>
            </div>
            <span className={reviewBadgeClass(summary.finalReview)} style={{ fontSize: 13, padding: '6px 12px' }}>
              <Award size={15} />
              Final Review: {summary.finalReview}
            </span>
          </div>

          {/* 4 Hero KPI Cards */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">
                Performance Score
                <Award size={16} color="var(--primary)" />
              </div>
              <div className="kpi-value tabular">
                {summary.performanceScore}
                <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-subtle)' }}>/ 100</span>
              </div>
              <div className="kpi-sub">50% Attendance + 50% Hours Achieved</div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                Attendance %
                <Calendar size={16} color="var(--emerald)" />
              </div>
              <div className="kpi-value tabular">{summary.attendancePct}%</div>
              <div className="kpi-sub">
                {summary.daysPresent} present / {settings.workingDaysPerWeek} working days
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                Hours Achieved %
                <TrendingUp size={16} color="var(--sky)" />
              </div>
              <div className="kpi-value tabular">{summary.hoursAchievedPct}%</div>
              <div className="kpi-sub">
                {summary.totalHoursWorked}h / {summary.expectedWeeklyHours}h target
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-label">
                Total Hours Worked
                <Clock size={16} color="var(--amber)" />
              </div>
              <div className="kpi-value tabular">{summary.totalHoursWorked} hrs</div>
              <div className="kpi-sub">
                Avg {summary.averageHoursPerDay} hrs/day · {summary.lateArrivals} late arrival
                {summary.lateArrivals === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {/* Mon-Sun Daily Attendance Table */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Daily Attendance (Monday to Sunday)</h2>
                <p className="card-subtitle">
                  Office start time: {formatTime12h(settings.officeStartTime)} · Click Edit/Add on any day to log or update attendance
                </p>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Day</th>
                    <th>In Time</th>
                    <th>Out Time</th>
                    <th>Hours Worked</th>
                    <th>Status</th>
                    <th>Work Done</th>
                    <th className="no-print" style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.days.map((d) => (
                    <tr key={d.date}>
                      <td className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {formatReadableDate(d.date)}
                      </td>
                      <td style={{ color: d.day === 'Saturday' || d.day === 'Sunday' ? 'var(--text-subtle)' : 'var(--text)' }}>
                        {d.day}
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {d.inTime ? formatTime12h(d.inTime) : '-'}
                          {d.isLate && (
                            <span className="badge badge-amber" title={`Arrived after ${formatTime12h(settings.officeStartTime)}`}>
                              <AlertTriangle size={11} />
                              Late
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        {d.outTime ? formatTime12h(d.outTime) : '-'}
                      </td>
                      <td className="tabular" style={{ fontWeight: 600 }}>
                        {d.hoursWorked !== null ? `${d.hoursWorked.toFixed(2)} h` : '-'}
                      </td>
                      <td>
                        <span className={statusBadgeClass(d.status)}>{d.status}</span>
                      </td>
                      <td style={{ minWidth: 200, color: d.workDone ? 'var(--text)' : 'var(--text-subtle)' }}>
                        {d.workDone || '-'}
                      </td>
                      <td className="no-print" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            setModalState({
                              open: true,
                              initialData: {
                                id: d.id,
                                employeeId: data.employee.id,
                                logDate: d.date,
                                inTime: d.inTime || '',
                                outTime: d.outTime || '',
                                status: d.status === 'No entry' ? 'Present' : d.status,
                                workDone: d.workDone || '',
                              },
                            })
                          }
                        >
                          {d.id ? <Edit3 size={14} /> : <Plus size={14} />}
                          {d.id ? 'Edit' : 'Add'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Complete Week Summary Metrics (all 11 metrics) */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Week Summary & Automatic Performance Calculation</h2>
                <p className="card-subtitle">
                  90+ Excellent · 75+ Good · 50+ Average · Below 50 Needs Improvement
                </p>
              </div>
              <span className={reviewBadgeClass(summary.finalReview)}>{summary.finalReview}</span>
            </div>

            <div className="card-body">
              <div className="summary-grid">
                <div className="summary-item">
                  <span className="summary-item-label">Days Present</span>
                  <span className="summary-item-value tabular">{summary.daysPresent}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Days Absent</span>
                  <span className="summary-item-value tabular">{summary.daysAbsent}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Days on Leave</span>
                  <span className="summary-item-value tabular">{summary.daysOnLeave}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Late Arrivals</span>
                  <span className="summary-item-value tabular">{summary.lateArrivals}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Total Hours Worked</span>
                  <span className="summary-item-value tabular">{summary.totalHoursWorked} hrs</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Average Hours / Day</span>
                  <span className="summary-item-value tabular">{summary.averageHoursPerDay} hrs</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Days with Work Recorded</span>
                  <span className="summary-item-value tabular">{summary.daysWithWorkRecorded}</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Attendance %</span>
                  <span className="summary-item-value tabular">{summary.attendancePct}%</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Hours Achieved %</span>
                  <span className="summary-item-value tabular">{summary.hoursAchievedPct}%</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Performance Score</span>
                  <span className="summary-item-value tabular">{summary.performanceScore} / 100</span>
                </div>
                <div className="summary-item">
                  <span className="summary-item-label">Final Review</span>
                  <span className="summary-item-value" style={{ fontSize: 16 }}>
                    <span className={reviewBadgeClass(summary.finalReview)}>{summary.finalReview}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {tasks.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Weekly Tasks Planned & Completed</h2>
                  <p className="card-subtitle tabular">
                    {completedTasksCount} of {tasks.length} tasks completed ({Math.round((completedTasksCount / tasks.length) * 100)}%)
                  </p>
                </div>
              </div>
              <div className="card-body" style={{ display: 'grid', gap: 8 }}>
                {tasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {t.completed ? (
                        <CheckCircle2 size={16} color="var(--emerald)" />
                      ) : (
                        <Circle size={16} color="var(--text-subtle)" />
                      )}
                      <span style={{ fontSize: 13.5, textDecoration: t.completed ? 'line-through' : 'none', color: t.completed ? 'var(--text-subtle)' : 'var(--text)' }}>
                        {t.title}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="tabular" style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                        {formatReadableDate(t.taskDate)}
                      </span>
                      <span className={`badge ${t.completed ? 'badge-green' : 'badge-amber'}`}>
                        {t.completed ? 'Done' : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      <LogEntryModal
        open={modalState.open}
        employees={employees}
        initialData={modalState.initialData}
        onClose={() => setModalState({ open: false, initialData: null })}
        onSaved={loadReview}
      />
      </div>

      {!lockedEmployee && (
        <AllEmployeesPrintModal
          open={printAllOpen}
          weekStarting={weekStarting}
          onClose={() => setPrintAllOpen(false)}
        />
      )}
    </>
  );
}
