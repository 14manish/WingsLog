import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import {
  formatReadableDate,
  formatTime12h,
  getCurrentTimeHHMM,
  getTodayISO,
  statusBadgeClass,
} from '../utils/date.js';
import LogEntryModal from './LogEntryModal.jsx';

export default function DailyLogView({ employees, settings }) {
  const [quickDate, setQuickDate] = useState(getTodayISO());
  const [todayLogs, setTodayLogs] = useState([]);
  const [quickWorkNotes, setQuickWorkNotes] = useState({});

  const [logs, setLogs] = useState([]);
  const [filterEmployee, setFilterEmployee] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterSearch, setFilterSearch] = useState('');

  const [busyEmpId, setBusyEmpId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [modalState, setModalState] = useState({ open: false, initialData: null });

  const loadTodayLogs = useCallback(async () => {
    try {
      const res = await api.listLogs({ fromDate: quickDate, toDate: quickDate, limit: 200 });
      setTodayLogs(res.logs);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }, [quickDate]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.listLogs({
        employeeId: filterEmployee,
        status: filterStatus,
        fromDate: filterFrom,
        toDate: filterTo,
        search: filterSearch,
        limit: 300,
      });
      setLogs(res.logs);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }, [filterEmployee, filterStatus, filterFrom, filterTo, filterSearch]);

  useEffect(() => {
    loadTodayLogs();
  }, [loadTodayLogs]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function refreshAll() {
    await Promise.all([loadTodayLogs(), loadHistory()]);
  }

  async function handleQuickCheckIn(emp) {
    setBusyEmpId(emp.id);
    setFeedback({ type: '', message: '' });
    try {
      const nowTime = getCurrentTimeHHMM();
      await api.checkIn({
        employeeId: emp.id,
        logDate: quickDate,
        time: nowTime,
        workDone: quickWorkNotes[emp.id] || undefined,
      });
      setFeedback({
        type: 'success',
        message: `${emp.name} checked in at ${formatTime12h(nowTime)}.`,
      });
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyEmpId(null);
    }
  }

  async function handleQuickCheckOut(emp) {
    setBusyEmpId(emp.id);
    setFeedback({ type: '', message: '' });
    try {
      const nowTime = getCurrentTimeHHMM();
      await api.checkOut({
        employeeId: emp.id,
        logDate: quickDate,
        time: nowTime,
        workDone: quickWorkNotes[emp.id] || undefined,
      });
      setFeedback({
        type: 'success',
        message: `${emp.name} checked out at ${formatTime12h(nowTime)}.`,
      });
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyEmpId(null);
    }
  }

  async function handleQuickStatus(emp, status) {
    setBusyEmpId(emp.id);
    setFeedback({ type: '', message: '' });
    try {
      const existing = todayLogs.find((l) => l.employeeId === emp.id);
      await api.upsertLog({
        employeeId: emp.id,
        logDate: quickDate,
        inTime: status === 'Absent' || status === 'Leave' ? null : existing?.inTime || null,
        outTime: status === 'Absent' || status === 'Leave' ? null : existing?.outTime || null,
        status,
        workDone: quickWorkNotes[emp.id] ?? existing?.workDone ?? '',
      });
      setFeedback({
        type: 'success',
        message: `${emp.name} marked as ${status} for ${formatReadableDate(quickDate)}.`,
      });
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusyEmpId(null);
    }
  }

  async function handleDeleteLog(log) {
    if (!window.confirm(`Delete log for ${log.employeeName} on ${formatReadableDate(log.logDate)}?`)) {
      return;
    }
    try {
      await api.deleteLog(log.id);
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  const todayMap = new Map(todayLogs.map((l) => [l.employeeId, l]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {feedback.message && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          <span>{feedback.message}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFeedback({ type: '', message: '' })}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile-Friendly Quick Check-In / Check-Out Panel */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Quick Check-In & Check-Out Board</h2>
            <p className="card-subtitle">
              Tap Check In / Check Out to timestamp instantly, or mark Half Day / Leave / Absent
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={quickDate}
              onChange={(e) => setQuickDate(e.target.value || getTodayISO())}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  initialData: { employeeId: employees[0]?.id, logDate: quickDate, status: 'Present' },
                })
              }
            >
              <Plus size={15} />
              Custom Entry
            </button>
          </div>
        </div>

        <div className="card-body">
          <div className="quick-grid">
            {employees.map((emp) => {
              const entry = todayMap.get(emp.id);
              const isLate =
                entry?.inTime &&
                settings?.officeStartTime &&
                entry.inTime > settings.officeStartTime;
              const isBusy = busyEmpId === emp.id;

              return (
                <div key={emp.id} className="quick-emp-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14.5 }}>{emp.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                        {emp.employeeCode} · {emp.department || 'General'}
                      </div>
                    </div>
                    <span className={statusBadgeClass(entry?.status || 'No entry')}>
                      {entry?.status || 'No entry'}
                    </span>
                  </div>

                  <div
                    className="tabular"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12.5,
                      color: 'var(--text-muted)',
                      background: 'var(--bg)',
                      padding: '7px 10px',
                      borderRadius: 6,
                    }}
                  >
                    <span>
                      In: <strong>{entry?.inTime ? formatTime12h(entry.inTime) : '-'}</strong>
                      {isLate && (
                        <AlertTriangle
                          size={12}
                          color="var(--amber)"
                          style={{ marginLeft: 4, verticalAlign: 'middle' }}
                          title="Late arrival"
                        />
                      )}
                    </span>
                    <span>
                      Out: <strong>{entry?.outTime ? formatTime12h(entry.outTime) : '-'}</strong>
                    </span>
                    <span>
                      Hrs: <strong>{entry?.hoursWorked != null ? `${entry.hoursWorked}h` : '-'}</strong>
                    </span>
                  </div>

                  <input
                    type="text"
                    className="input"
                    style={{ padding: '7px 10px', fontSize: 12.5 }}
                    placeholder="Work done note (optional)..."
                    value={
                      quickWorkNotes[emp.id] !== undefined
                        ? quickWorkNotes[emp.id]
                        : entry?.workDone || ''
                    }
                    onChange={(e) =>
                      setQuickWorkNotes((prev) => ({ ...prev, [emp.id]: e.target.value }))
                    }
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={isBusy}
                      onClick={() => handleQuickCheckIn(emp)}
                    >
                      <LogIn size={14} />
                      Check In
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => handleQuickCheckOut(emp)}
                    >
                      <LogOut size={14} />
                      Check Out
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {['Half Day', 'Leave', 'Absent'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flex: 1, fontSize: 11.5, padding: '5px 6px' }}
                        disabled={isBusy}
                        onClick={() => handleQuickStatus(emp, st)}
                      >
                        {st}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '5px 8px' }}
                      onClick={() =>
                        setModalState({
                          open: true,
                          initialData: entry || {
                            employeeId: emp.id,
                            logDate: quickDate,
                            status: 'Present',
                          },
                        })
                      }
                      title="Edit details"
                    >
                      <Edit3 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filterable Daily Log History */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Daily Attendance Log History</h2>
            <p className="card-subtitle">
              All logged entries across employees and dates ({logs.length} shown)
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              setModalState({
                open: true,
                initialData: { employeeId: employees[0]?.id, logDate: getTodayISO(), status: 'Present' },
              })
            }
          >
            <Plus size={15} />
            Add Log Entry
          </button>
        </div>

        <div className="card-body" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 14 }}>
          <div className="controls-bar">
            <div className="field-group" style={{ flex: '1 1 180px' }}>
              <label className="field-label">Search Work / Name</label>
              <div style={{ position: 'relative' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-subtle)' }}
                />
                <input
                  type="text"
                  className="input"
                  style={{ paddingLeft: 32 }}
                  placeholder="Search..."
                  value={filterSearch}
                  onChange={(e) => setFilterSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group" style={{ minWidth: 170 }}>
              <label className="field-label">Employee</label>
              <select
                className="select"
                value={filterEmployee}
                onChange={(e) => setFilterEmployee(e.target.value)}
              >
                <option value="">All Employees</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} — {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group" style={{ minWidth: 130 }}>
              <label className="field-label">Status</label>
              <select
                className="select"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Half Day">Half Day</option>
                <option value="Leave">Leave</option>
                <option value="Absent">Absent</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">From</label>
              <input
                type="date"
                className="input"
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">To</label>
              <input
                type="date"
                className="input"
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
              />
            </div>

            {(filterEmployee || filterStatus !== 'All' || filterFrom || filterTo || filterSearch) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setFilterEmployee('');
                  setFilterStatus('All');
                  setFilterFrom('');
                  setFilterTo('');
                  setFilterSearch('');
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Employee</th>
                <th>In Time</th>
                <th>Out Time</th>
                <th>Hours</th>
                <th>Status</th>
                <th>Work Done</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-subtle)', padding: 28 }}>
                    No attendance logs found yet. Use the Quick Check-In board above or click Add Log Entry.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isLate =
                    log.inTime &&
                    settings?.officeStartTime &&
                    log.inTime > settings.officeStartTime;
                  return (
                    <tr key={log.id}>
                      <td className="tabular" style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {formatReadableDate(log.logDate)}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{log.employeeName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                          {log.employeeCode} · {log.department || 'General'}
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        {log.inTime ? formatTime12h(log.inTime) : '-'}{' '}
                        {isLate && <span className="badge badge-amber">Late</span>}
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        {log.outTime ? formatTime12h(log.outTime) : '-'}
                      </td>
                      <td className="tabular" style={{ fontWeight: 600 }}>
                        {log.hoursWorked !== null ? `${log.hoursWorked.toFixed(2)} h` : '-'}
                      </td>
                      <td>
                        <span className={statusBadgeClass(log.status)}>{log.status}</span>
                      </td>
                      <td style={{ minWidth: 180 }}>{log.workDone || '-'}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setModalState({ open: true, initialData: log })}
                          title="Edit"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--rose)' }}
                          onClick={() => handleDeleteLog(log)}
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <LogEntryModal
        open={modalState.open}
        employees={employees}
        initialData={modalState.initialData}
        onClose={() => setModalState({ open: false, initialData: null })}
        onSaved={refreshAll}
      />
    </div>
  );
}
