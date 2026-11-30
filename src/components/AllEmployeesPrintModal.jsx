import { useEffect, useState } from 'react';
import { AlertTriangle, Award, Printer, Users, X } from 'lucide-react';
import { api } from '../api.js';
import {
  formatReadableDate,
  formatTime12h,
  reviewBadgeClass,
  statusBadgeClass,
} from '../utils/date.js';

export default function AllEmployeesPrintModal({ open, weekStarting, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pageBreakPerEmployee, setPageBreakPerEmployee] = useState(false);
  const [includeTeamSummary, setIncludeTeamSummary] = useState(true);
  const [hideEmptyDays, setHideEmptyDays] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.getTeamWeekly(weekStarting);
        if (!cancelled) setData(res);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load all employee reviews.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, weekStarting]);

  if (!open) return null;

  const rows = data?.rows || [];
  const settings = data?.settings;
  const avgScore =
    rows.length === 0
      ? 0
      : Math.round(rows.reduce((sum, r) => sum + r.summary.performanceScore, 0) / rows.length);
  const totalTeamHours =
    Math.round(rows.reduce((sum, r) => sum + r.summary.totalHoursWorked, 0) * 100) / 100;

  return (
    <div className="print-report-backdrop" onClick={onClose}>
      <div className="print-report-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="print-report-toolbar no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={18} color="var(--primary)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                All Employees Weekly Review — Print Preview
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-subtle)' }}>
                Compact multi-employee layout ({rows.length} employees)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeTeamSummary}
                onChange={(e) => setIncludeTeamSummary(e.target.checked)}
              />
              Team summary
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={hideEmptyDays}
                onChange={(e) => setHideEmptyDays(e.target.checked)}
              />
              Hide empty days
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={pageBreakPerEmployee}
                onChange={(e) => setPageBreakPerEmployee(e.target.checked)}
              />
              1 per page
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.print()}
              disabled={loading || rows.length === 0}
            >
              <Printer size={15} />
              Print / Save PDF
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              <X size={15} />
              Close
            </button>
          </div>
        </div>

        <div className="print-report-body">
          {error && <div className="alert alert-error">{error}</div>}

          {loading ? (
            <div style={{ padding: 24, color: 'var(--text-subtle)' }}>
              Loading all employees' weekly reviews...
            </div>
          ) : data ? (
            <>
              {/* Report Header */}
              <div
                style={{
                  borderBottom: '2px solid var(--border)',
                  paddingBottom: 8,
                  marginBottom: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div>
                  <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                    All Employees Weekly Attendance & Performance Review
                  </h1>
                  <div style={{ fontSize: 12, color: 'var(--text-subtle)', marginTop: 2 }}>
                    Week: {formatReadableDate(data.weekStarting)} – {formatReadableDate(data.weekEnding)} (Mon–Sun) ·{' '}
                    Start: {formatTime12h(settings.officeStartTime)} · {settings.standardHoursPerDay}h/day · {settings.workingDaysPerWeek} days/wk
                  </div>
                </div>
                <div className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                  Staff: {rows.length} · Team Avg: {avgScore}/100 · Team Hours: {totalTeamHours}h
                </div>
              </div>

              {/* Team Summary Comparison Table */}
              {includeTeamSummary && (
                <div className="print-emp-section">
                  <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 6 }}>
                    Team Overview Summary
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Employee</th>
                          <th>Dept</th>
                          <th>Pres</th>
                          <th>Abs</th>
                          <th>Lve</th>
                          <th>Late</th>
                          <th>Hrs</th>
                          <th>Avg</th>
                          <th>Work</th>
                          <th>Att%</th>
                          <th>Hrs%</th>
                          <th>Score</th>
                          <th>Review</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(({ employee, summary }) => (
                          <tr key={employee.id}>
                            <td className="tabular" style={{ fontWeight: 600 }}>{employee.employeeCode}</td>
                            <td style={{ fontWeight: 600 }}>{employee.name}</td>
                            <td>{employee.department || '-'}</td>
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Individual Employee Compact Reviews */}
              {rows.map(({ employee, days = [], summary }, idx) => {
                const visibleDays = hideEmptyDays
                  ? days.filter((d) => d.status !== 'No entry')
                  : days;
                const shouldBreak =
                  pageBreakPerEmployee && (includeTeamSummary || idx > 0);
                return (
                  <section
                    key={employee.id}
                    className={`print-emp-section ${shouldBreak ? 'print-page-break' : ''}`}
                  >
                    {/* Main Employee Details + Final Review */}
                    <div className="print-emp-header">
                      <div>
                        <span style={{ fontSize: 14.5, fontWeight: 700 }}>
                          {employee.name}
                        </span>{' '}
                        <span style={{ fontWeight: 500, fontSize: 12, color: 'var(--text-subtle)' }}>
                          ({employee.employeeCode} · {employee.department || 'General'})
                        </span>
                      </div>
                      <span className={reviewBadgeClass(summary.finalReview)}>
                        <Award size={12} />
                        Score: {summary.performanceScore}/100 · {summary.finalReview}
                      </span>
                    </div>

                    {/* Single-Row Review Summary Metrics */}
                    <div className="print-summary-strip">
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Present</div>
                        <div className="print-summary-cell-val tabular">{summary.daysPresent} d</div>
                      </div>
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Absent / Leave</div>
                        <div className="print-summary-cell-val tabular">
                          {summary.daysAbsent} / {summary.daysOnLeave}
                        </div>
                      </div>
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Late Arrivals</div>
                        <div className="print-summary-cell-val tabular">{summary.lateArrivals}</div>
                      </div>
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Total / Avg Hrs</div>
                        <div className="print-summary-cell-val tabular">
                          {summary.totalHoursWorked}h / {summary.averageHoursPerDay}h
                        </div>
                      </div>
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Work Recorded</div>
                        <div className="print-summary-cell-val tabular">{summary.daysWithWorkRecorded} d</div>
                      </div>
                      <div className="print-summary-cell">
                        <div className="print-summary-cell-label">Att% / Hrs%</div>
                        <div className="print-summary-cell-val tabular">
                          {summary.attendancePct}% / {summary.hoursAchievedPct}%
                        </div>
                      </div>
                    </div>

                    {/* Compact Mon-Sun Daily Attendance */}
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Day</th>
                            <th>In</th>
                            <th>Out</th>
                            <th>Hours</th>
                            <th>Status</th>
                            <th>Work Done</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleDays.length === 0 ? (
                            <tr>
                              <td colSpan={7} style={{ color: 'var(--text-subtle)', textAlign: 'center' }}>
                                No entries recorded for this week
                              </td>
                            </tr>
                          ) : (
                            visibleDays.map((d) => (
                              <tr key={d.date}>
                                <td className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                                  {formatReadableDate(d.date)}
                                </td>
                                <td>{d.day.slice(0, 3)}</td>
                                <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                                  {d.inTime ? formatTime12h(d.inTime) : '-'}
                                  {d.isLate && (
                                    <span className="badge badge-amber" style={{ marginLeft: 4 }}>
                                      <AlertTriangle size={9} />
                                      Late
                                    </span>
                                  )}
                                </td>
                                <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                                  {d.outTime ? formatTime12h(d.outTime) : '-'}
                                </td>
                                <td className="tabular" style={{ fontWeight: 600 }}>
                                  {d.hoursWorked !== null ? `${d.hoursWorked.toFixed(2)}h` : '-'}
                                </td>
                                <td>
                                  <span className={statusBadgeClass(d.status)}>{d.status}</span>
                                </td>
                                <td>{d.workDone || '-'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
