import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  CopyCheck,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import {
  formatReadableDate,
  formatTime12h,
  getCurrentTimeHHMM,
  getMondayOfWeek,
  getTodayISO,
  previewHours,
  statusBadgeClass,
} from '../utils/date.js';
import WeeklyReviewView from './WeeklyReviewView.jsx';

const STATUS_OPTIONS = ['Present', 'Half Day', 'Leave', 'Absent'];

export default function EmployeePortalView({
  employee,
  settings,
  isDefaultPassword,
  onPasswordChanged,
}) {
  const [subTab, setSubTab] = useState('today');
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [weekStarting, setWeekStarting] = useState(() => getMondayOfWeek(getTodayISO()));

  // Attendance form state for selectedDate
  const [inTime, setInTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [status, setStatus] = useState('Present');
  const [workDone, setWorkDone] = useState('');
  const [currentLog, setCurrentLog] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);

  // Tasks state ("tasks to complete")
  const [tasks, setTasks] = useState([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState('Normal');
  const [showAllDatesTasks, setShowAllDatesTasks] = useState(false);

  // Passcode modal
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const loadDayData = useCallback(async () => {
    try {
      const [dayLogsRes, historyRes, tasksRes] = await Promise.all([
        api.listLogs({ fromDate: selectedDate, toDate: selectedDate, limit: 1 }),
        api.listLogs({ limit: 15 }),
        api.listTasks(showAllDatesTasks ? {} : { taskDate: selectedDate }),
      ]);

      const entry = dayLogsRes.logs?.[0] || null;
      setCurrentLog(entry);
      setInTime(entry?.inTime || '');
      setOutTime(entry?.outTime || '');
      setStatus(entry?.status || 'Present');
      setWorkDone(entry?.workDone || '');
      setRecentLogs(historyRes.logs || []);
      setTasks(tasksRes.tasks || []);
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Could not load your records.' });
    }
  }, [selectedDate, showAllDatesTasks]);

  useEffect(() => {
    loadDayData();
  }, [loadDayData]);

  async function handleQuickCheckIn() {
    setBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      const nowTime = getCurrentTimeHHMM();
      await api.checkIn({
        logDate: selectedDate,
        time: nowTime,
        workDone,
      });
      setFeedback({
        type: 'success',
        message: `Checked in at ${formatTime12h(nowTime)}.`,
      });
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickCheckOut() {
    setBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      const nowTime = getCurrentTimeHHMM();
      await api.checkOut({
        logDate: selectedDate,
        time: nowTime,
        workDone,
      });
      setFeedback({
        type: 'success',
        message: `Checked out at ${formatTime12h(nowTime)}.`,
      });
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAttendance(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ type: '', message: '' });
    try {
      await api.upsertLog({
        logDate: selectedDate,
        inTime: status === 'Absent' || status === 'Leave' ? null : inTime || null,
        outTime: status === 'Absent' || status === 'Leave' ? null : outTime || null,
        status,
        workDone,
      });
      setFeedback({
        type: 'success',
        message: `Saved timing and work details for ${formatReadableDate(selectedDate)}.`,
      });
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTask(e) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setFeedback({ type: '', message: '' });
    try {
      await api.createTask({
        taskDate: selectedDate,
        title: newTaskTitle.trim(),
        priority: newTaskPriority,
      });
      setNewTaskTitle('');
      setNewTaskPriority('Normal');
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleToggleTask(task) {
    try {
      await api.updateTask(task.id, { completed: !task.completed });
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  async function handleDeleteTask(taskId) {
    try {
      await api.deleteTask(taskId);
      await loadDayData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    }
  }

  function handleCopyCompletedToWorkDone() {
    const completedTitles = tasks.filter((t) => t.completed).map((t) => t.title);
    if (completedTitles.length === 0) {
      setFeedback({ type: 'error', message: 'Mark at least one task as completed first.' });
      return;
    }
    const text = completedTitles.join('; ');
    setWorkDone((prev) => {
      if (!prev.trim()) return text;
      const missing = completedTitles.filter((t) => !prev.includes(t));
      return missing.length > 0 ? `${prev.trim()}; ${missing.join('; ')}` : prev;
    });
    setFeedback({
      type: 'success',
      message: 'Copied completed tasks into Work Done — click Save Timing & Work (or Check Out) to record.',
    });
  }

  async function handleChangePasscode(e) {
    e.preventDefault();
    setSavingPwd(true);
    setFeedback({ type: '', message: '' });
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwdModalOpen(false);
      onPasswordChanged();
      setFeedback({ type: 'success', message: 'Your personal passcode has been updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingPwd(false);
    }
  }

  const computedHours = previewHours(inTime, outTime);
  const isLate =
    inTime && settings?.officeStartTime && inTime > settings.officeStartTime;

  const totalTasks = tasks.length;
  const completedCount = tasks.filter((t) => t.completed).length;
  const taskProgressPct = totalTasks === 0 ? 0 : Math.round((completedCount / totalTasks) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Welcome & Sub-navigation */}
      <div className="card no-print">
        <div className="card-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {employee.name}{' '}
              <span style={{ fontWeight: 500, fontSize: 13.5, color: 'var(--text-subtle)' }}>
                ({employee.employeeCode} · {employee.department || 'General'})
              </span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-subtle)', marginTop: 2 }}>
              Office Start: {formatTime12h(settings.officeStartTime)} · Standard: {settings.standardHoursPerDay} hrs/day
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${subTab === 'today' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSubTab('today')}
            >
              <ClipboardCheck size={15} />
              Daily Log & Tasks
            </button>
            <button
              type="button"
              className={`btn btn-sm ${subTab === 'weekly' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setSubTab('weekly')}
            >
              <CalendarDays size={15} />
              My Weekly Review
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setPwdModalOpen(true)}
            >
              <KeyRound size={15} />
              Change Passcode
            </button>
          </div>
        </div>
      </div>

      {isDefaultPassword && (
        <div className="alert alert-warning no-print" style={{ marginBottom: 0 }}>
          <div>
            <strong>Security tip:</strong> You are using your default passcode (<code>{employee.employeeCode.toLowerCase()}</code>).{' '}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ padding: '2px 6px', textDecoration: 'underline', color: 'inherit' }}
              onClick={() => setPwdModalOpen(true)}
            >
              Set your personal passcode
            </button>
            .
          </div>
        </div>
      )}

      {feedback.message && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'} no-print`} style={{ marginBottom: 0 }}>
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

      {subTab === 'weekly' ? (
        <WeeklyReviewView
          employees={[employee]}
          selectedEmployeeId={employee.id}
          onSelectEmployee={() => {}}
          weekStarting={weekStarting}
          onChangeWeek={setWeekStarting}
          lockedEmployee={employee}
        />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18, alignItems: 'start' }}>
            {/* Card 1: Daily Timing & Work Done */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">My Timing & Work Done</h2>
                  <p className="card-subtitle">
                    Tap Check In / Check Out or update your timing & work details
                  </p>
                </div>
                <input
                  type="date"
                  className="input"
                  style={{ width: 'auto' }}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value || getTodayISO())}
                />
              </div>

              <form onSubmit={handleSaveAttendance} className="card-body" style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={statusBadgeClass(currentLog?.status || 'No entry')}>
                      {currentLog?.status || 'Not logged yet'}
                    </span>
                    {isLate && (
                      <span className="badge badge-amber">
                        <AlertTriangle size={12} />
                        Late arrival
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      disabled={busy}
                      onClick={handleQuickCheckIn}
                    >
                      <LogIn size={14} />
                      Check In Now
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={handleQuickCheckOut}
                    >
                      <LogOut size={14} />
                      Check Out Now
                    </button>
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label">Status</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setStatus(opt);
                          if (opt === 'Absent' || opt === 'Leave') {
                            setInTime('');
                            setOutTime('');
                          }
                        }}
                        className={`btn btn-sm ${status === opt ? 'btn-primary' : 'btn-secondary'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div className="field-group">
                    <label className="field-label">In Time</label>
                    <input
                      type="time"
                      className="input"
                      value={inTime}
                      onChange={(e) => setInTime(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">Out Time</label>
                    <input
                      type="time"
                      className="input"
                      value={outTime}
                      onChange={(e) => setOutTime(e.target.value)}
                    />
                  </div>
                  <div className="field-group">
                    <label className="field-label">Hours</label>
                    <div
                      className="input tabular"
                      style={{
                        background: 'var(--bg)',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        fontWeight: 600,
                      }}
                    >
                      {computedHours !== null ? `${computedHours.toFixed(2)} h` : '-'}
                    </div>
                  </div>
                </div>

                <div className="field-group">
                  <label className="field-label">Work Done Today (details)</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={workDone}
                    onChange={(e) => setWorkDone(e.target.value)}
                    placeholder="What work did you complete today?"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Save size={15} />
                    {busy ? 'Saving...' : 'Save Timing & Work'}
                  </button>
                </div>
              </form>
            </div>

            {/* Card 2: Tasks to Complete */}
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Tasks to Complete</h2>
                  <p className="card-subtitle tabular">
                    {totalTasks === 0
                      ? 'Add your target tasks for the day'
                      : `${completedCount} of ${totalTasks} completed (${taskProgressPct}%)`}
                  </p>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, cursor: 'pointer', color: 'var(--text-muted)' }}>
                  <input
                    type="checkbox"
                    checked={showAllDatesTasks}
                    onChange={(e) => setShowAllDatesTasks(e.target.checked)}
                  />
                  Show all dates
                </label>
              </div>

              <div className="card-body" style={{ display: 'grid', gap: 14 }}>
                {/* Progress Bar */}
                <div>
                  <div style={{ height: 8, background: 'var(--surface-muted)', borderRadius: 999, overflow: 'hidden' }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${taskProgressPct}%`,
                        background: taskProgressPct === 100 && totalTasks > 0 ? 'var(--emerald)' : 'var(--primary)',
                        transition: 'width 0.2s ease',
                      }}
                    />
                  </div>
                </div>

                {/* Add Task Form */}
                <form onSubmit={handleAddTask} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="input"
                    style={{ flex: '1 1 180px' }}
                    placeholder="Add a task you need to complete..."
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    required
                  />
                  <select
                    className="select"
                    style={{ width: 110 }}
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value)}
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                  </select>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={15} />
                    Add
                  </button>
                </form>

                {/* Task Checklist */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {tasks.length === 0 ? (
                    <div style={{ padding: '18px 12px', textAlign: 'center', color: 'var(--text-subtle)', fontSize: 13, background: 'var(--bg)', borderRadius: 8 }}>
                      No tasks added for {formatReadableDate(selectedDate)} yet.
                    </div>
                  ) : (
                    tasks.map((task) => (
                      <div
                        key={task.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          background: task.completed ? '#f8fafc' : '#fff',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                            flex: 1,
                            color: task.completed ? 'var(--text-subtle)' : 'var(--text)',
                          }}
                        >
                          {task.completed ? (
                            <CheckCircle2 size={18} color="var(--emerald)" style={{ flexShrink: 0 }} />
                          ) : (
                            <Circle size={18} color="var(--text-subtle)" style={{ flexShrink: 0 }} />
                          )}
                          <div>
                            <div
                              style={{
                                fontSize: 13.5,
                                fontWeight: 500,
                                textDecoration: task.completed ? 'line-through' : 'none',
                              }}
                            >
                              {task.title}
                            </div>
                            {showAllDatesTasks && (
                              <div style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                                {formatReadableDate(task.taskDate)}
                              </div>
                            )}
                          </div>
                        </button>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {task.priority === 'High' && (
                            <span className="badge badge-amber">High</span>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--rose)', padding: '4px 6px' }}
                            onClick={() => handleDeleteTask(task.id)}
                            title="Delete task"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {completedCount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyCompletedToWorkDone}
                    >
                      <CopyCheck size={14} />
                      Copy Completed Tasks to Work Done
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: My Recent Logs */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">My Recent Attendance Logs</h2>
                <p className="card-subtitle">Click any date row to load and edit it above</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>In Time</th>
                    <th>Out Time</th>
                    <th>Hours</th>
                    <th>Status</th>
                    <th>Work Done</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-subtle)', padding: 24 }}>
                        No attendance logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    recentLogs.map((log) => (
                      <tr
                        key={log.id}
                        className="clickable-row"
                        onClick={() => setSelectedDate(log.logDate)}
                      >
                        <td className="tabular" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                          {formatReadableDate(log.logDate)}
                        </td>
                        <td className="tabular">{log.inTime ? formatTime12h(log.inTime) : '-'}</td>
                        <td className="tabular">{log.outTime ? formatTime12h(log.outTime) : '-'}</td>
                        <td className="tabular" style={{ fontWeight: 600 }}>
                          {log.hoursWorked !== null ? `${log.hoursWorked.toFixed(2)} h` : '-'}
                        </td>
                        <td>
                          <span className={statusBadgeClass(log.status)}>{log.status}</span>
                        </td>
                        <td>{log.workDone || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Change Personal Passcode Modal */}
      {pwdModalOpen && (
        <div className="modal-backdrop" onClick={() => setPwdModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Change My Passcode</h2>
                <p className="card-subtitle">
                  {isDefaultPassword ? (
                    <>
                      Your current default passcode is <code>{employee.employeeCode.toLowerCase()}</code>.
                    </>
                  ) : (
                    'Enter your current passcode and choose a new personal passcode.'
                  )}
                </p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setPwdModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleChangePasscode} className="card-body" style={{ display: 'grid', gap: 14 }}>
              <div className="field-group">
                <label className="field-label">Current Passcode</label>
                <input
                  type="password"
                  className="input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">New Passcode (min 4 characters)</label>
                <input
                  type="password"
                  className="input"
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPwdModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingPwd}>
                  {savingPwd ? 'Saving...' : 'Update Passcode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
