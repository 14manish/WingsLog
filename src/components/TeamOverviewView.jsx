import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer, Users } from 'lucide-react';
import { api } from '../api.js';
import {
  addDays,
  downloadCSV,
  formatReadableDate,
  getMondayOfWeek,
  getTodayISO,
  reviewBadgeClass,
} from '../utils/date.js';
import AllEmployeesPrintModal from './AllEmployeesPrintModal.jsx';

export default function TeamOverviewView({ weekStarting, onChangeWeek, onOpenEmployeeReview }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printAllOpen, setPrintAllOpen] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTeamWeekly(weekStarting);
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load team overview.');
    } finally {
      setLoading(false);
    }
  }, [weekStarting]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const rows = data?.rows || [];
  const avgScore =
    rows.length === 0
      ? 0
      : Math.round(rows.reduce((sum, r) => sum + r.summary.performanceScore, 0) / rows.length);
  const totalHours =
    Math.round(rows.reduce((sum, r) => sum + r.summary.totalHoursWorked, 0) * 100) / 100;
  const totalLates = rows.reduce((sum, r) => sum + r.summary.lateArrivals, 0);

  function handleExportTeamCSV() {
    if (!data) return;
    const headers = [
      'Employee ID',
      'Employee Name',
      'Department',
      'Days Present',
      'Days Absent',
      'Days on Leave',
      'Late Arrivals',
      'Total Hours',
      'Avg Hours/Day',
      'Work Recorded Days',
      'Attendance %',
      'Hours Achieved %',
      'Performance Score',
      'Final Review',
    ];
    const csvRows = rows.map(({ employee, summary }) => [
      employee.employeeCode,
      employee.name,
      employee.department,
      summary.daysPresent,
      summary.daysAbsent,
      summary.daysOnLeave,
      summary.lateArrivals,
      summary.totalHoursWorked,
      summary.averageHoursPerDay,
      summary.daysWithWorkRecorded,
      `${summary.attendancePct}%`,
      `${summary.hoursAchievedPct}%`,
      summary.performanceScore,
      summary.finalReview,
    ]);
    downloadCSV(`Team_Weekly_Overview_${data.weekStarting}.csv`, headers, csvRows);
  }

  return (
    <>
      <div className={printAllOpen ? 'no-print' : ''} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="card">
        <div className="card-body controls-bar" style={{ justifyContent: 'space-between' }}>
          <div className="field-group" style={{ minWidth: 270 }}>
            <label className="field-label">Week Starting (Monday)</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onChangeWeek(addDays(weekStarting, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <input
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

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportTeamCSV}
              disabled={!data || rows.length === 0}
            >
              <Download size={15} />
              Export Team CSV
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setPrintAllOpen(true)}
              disabled={!data || rows.length === 0}
            >
              <Printer size={15} />
              Print All Reviews
            </button>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            Active Employees
            <Users size={16} color="var(--primary)" />
          </div>
          <div className="kpi-value tabular">{rows.length}</div>
          <div className="kpi-sub">
            {data ? `${formatReadableDate(data.weekStarting)} – ${formatReadableDate(data.weekEnding)}` : ''}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Team Average Score</div>
          <div className="kpi-value tabular">{avgScore} / 100</div>
          <div className="kpi-sub">Across all active staff</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Team Hours</div>
          <div className="kpi-value tabular">{totalHours} hrs</div>
          <div className="kpi-sub">Logged this week</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Total Late Arrivals</div>
          <div className="kpi-value tabular">{totalLates}</div>
          <div className="kpi-sub">After {data?.settings?.officeStartTime || '09:30'}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Team Weekly Performance Summary</h2>
            <p className="card-subtitle">Click any employee row to view their full Monday–Sunday breakdown</p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Present</th>
                <th>Absent</th>
                <th>Leave</th>
                <th>Late</th>
                <th>Total Hrs</th>
                <th>Avg/Day</th>
                <th>Work Days</th>
                <th>Attendance %</th>
                <th>Hours %</th>
                <th>Score</th>
                <th>Final Review</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: 24, color: 'var(--text-subtle)' }}>
                    Loading team metrics...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: 24, color: 'var(--text-subtle)' }}>
                    No active employees found.
                  </td>
                </tr>
              ) : (
                rows.map(({ employee, summary }) => (
                  <tr
                    key={employee.id}
                    className="clickable-row"
                    onClick={() => onOpenEmployeeReview(employee.id)}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{employee.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                        {employee.employeeCode} · {employee.department || 'General'}
                      </div>
                    </td>
                    <td className="tabular">{summary.daysPresent}</td>
                    <td className="tabular">{summary.daysAbsent}</td>
                    <td className="tabular">{summary.daysOnLeave}</td>
                    <td className="tabular">{summary.lateArrivals}</td>
                    <td className="tabular" style={{ fontWeight: 600 }}>{summary.totalHoursWorked}h</td>
                    <td className="tabular">{summary.averageHoursPerDay}h</td>
                    <td className="tabular">{summary.daysWithWorkRecorded}</td>
                    <td className="tabular">{summary.attendancePct}%</td>
                    <td className="tabular">{summary.hoursAchievedPct}%</td>
                    <td className="tabular" style={{ fontWeight: 700 }}>{summary.performanceScore}</td>
                    <td>
                      <span className={reviewBadgeClass(summary.finalReview)}>
                        {summary.finalReview}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      <AllEmployeesPrintModal
        open={printAllOpen}
        weekStarting={weekStarting}
        onClose={() => setPrintAllOpen(false)}
      />
    </>
  );
}
