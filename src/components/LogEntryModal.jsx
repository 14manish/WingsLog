import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api.js';
import { previewHours } from '../utils/date.js';

const STATUS_OPTIONS = ['Present', 'Half Day', 'Leave', 'Absent'];

export default function LogEntryModal({ open, employees, initialData, onClose, onSaved }) {
  const [employeeId, setEmployeeId] = useState('');
  const [logDate, setLogDate] = useState('');
  const [inTime, setInTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [status, setStatus] = useState('Present');
  const [workDone, setWorkDone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setEmployeeId(String(initialData?.employeeId || employees[0]?.id || ''));
    setLogDate(initialData?.logDate || '');
    setInTime(initialData?.inTime || '');
    setOutTime(initialData?.outTime || '');
    setStatus(
      initialData?.status && initialData.status !== 'No entry'
        ? initialData.status
        : 'Present'
    );
    setWorkDone(initialData?.workDone || '');
  }, [open, initialData, employees]);

  if (!open) return null;

  const computedHours = previewHours(inTime, outTime);

  function handleStatusChange(nextStatus) {
    setStatus(nextStatus);
    if (nextStatus === 'Absent' || nextStatus === 'Leave') {
      setInTime('');
      setOutTime('');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        employeeId: Number(employeeId),
        logDate,
        inTime: inTime || null,
        outTime: outTime || null,
        status,
        workDone,
      };
      if (initialData?.id) {
        await api.updateLog(initialData.id, payload);
      } else {
        await api.upsertLog(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save attendance log.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {initialData?.id ? 'Edit Attendance Entry' : 'Log Daily Attendance'}
            </h2>
            <p className="card-subtitle">
              Hours worked are calculated automatically from In & Out times.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="card-body" style={{ display: 'grid', gap: 14 }}>
          {error && <div className="alert alert-error" style={{ marginBottom: 0 }}>{error}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field-group">
              <label className="field-label">Employee</label>
              <select
                className="select"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} — {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Date</label>
              <input
                type="date"
                className="input"
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Status</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleStatusChange(opt)}
                  className={`btn btn-sm ${status === opt ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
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
              <label className="field-label">Hours Worked</label>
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
                {computedHours !== null ? `${computedHours.toFixed(2)} hrs` : '-'}
              </div>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Work Done (details)</label>
            <textarea
              className="textarea"
              rows={3}
              value={workDone}
              onChange={(e) => setWorkDone(e.target.value)}
              placeholder="Describe tasks completed, deliverables, or leave/absence notes..."
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
