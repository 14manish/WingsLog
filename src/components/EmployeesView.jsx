import { useState } from 'react';
import { Archive, Edit3, KeyRound, RotateCcw, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '../api.js';

export default function EmployeesView({ employees, onRefresh }) {
  const [employeeCode, setEmployeeCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [editing, setEditing] = useState(null);
  const [passcodeModal, setPasscodeModal] = useState(null);
  const [newPasscode, setNewPasscode] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSaving(true);
    try {
      await api.createEmployee({
        employeeCode,
        name,
        department,
        password: initialPassword || undefined,
      });
      setEmployeeCode('');
      setName('');
      setDepartment('');
      setInitialPassword('');
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Could not add employee.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.updateEmployee(editing.id, {
        employeeCode: editing.employeeCode,
        name: editing.name,
        department: editing.department,
      });
      setEditing(null);
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Could not update employee.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(emp) {
    try {
      await api.updateEmployee(emp.id, { active: !emp.active });
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(emp) {
    if (!window.confirm(`Permanently delete ${emp.name} and all their daily logs?`)) {
      return;
    }
    try {
      await api.deleteEmployee(emp.id);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSavePasscode(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSaving(true);
    try {
      await api.setEmployeePassword(passcodeModal.id, newPasscode);
      setFeedback(`Passcode updated for ${passcodeModal.name}.`);
      setPasscodeModal(null);
      setNewPasscode('');
      await onRefresh();
    } catch (err) {
      setError(err.message || 'Could not update passcode.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {error && <div className="alert alert-error">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Add New Employee</h2>
            <p className="card-subtitle">
              New employees appear automatically in the Weekly Review and Daily Log dropdowns.
            </p>
          </div>
        </div>
        <form onSubmit={handleCreate} className="card-body controls-bar">
          <div className="field-group" style={{ width: 130 }}>
            <label className="field-label">Employee ID</label>
            <input
              type="text"
              className="input"
              placeholder="E009"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value)}
              required
            />
          </div>
          <div className="field-group" style={{ flex: '1 1 200px' }}>
            <label className="field-label">Employee Name</label>
            <input
              type="text"
              className="input"
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field-group" style={{ flex: '1 1 150px' }}>
            <label className="field-label">Department</label>
            <input
              type="text"
              className="input"
              placeholder="Software, Mechanical, GIS..."
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>
          <div className="field-group" style={{ width: 170 }}>
            <label className="field-label">Passcode (optional)</label>
            <input
              type="password"
              className="input"
              placeholder="Default: lowercase ID"
              value={initialPassword}
              onChange={(e) => setInitialPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <UserPlus size={16} />
            Add Employee
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Employee Directory ({employees.length})</h2>
            <p className="card-subtitle">
              Pre-populated from your Employee List sheet; edit or archive anytime.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Name</th>
                <th>Department</th>
                <th>Passcode</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="tabular" style={{ fontWeight: 600 }}>{emp.employeeCode}</td>
                  <td style={{ fontWeight: 500 }}>{emp.name}</td>
                  <td>{emp.department || '-'}</td>
                  <td>
                    <span className={`badge ${emp.hasCustomPassword ? 'badge-indigo' : 'badge-amber'}`}>
                      {emp.hasCustomPassword ? 'Custom set' : `Default: ${emp.employeeCode.toLowerCase()}`}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${emp.active ? 'badge-green' : 'badge-slate'}`}>
                      {emp.active ? 'Active' : 'Archived'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setPasscodeModal(emp);
                        setNewPasscode('');
                      }}
                      title="Set or reset employee passcode"
                    >
                      <KeyRound size={14} />
                      Passcode
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditing({ ...emp })}
                      title="Edit"
                    >
                      <Edit3 size={14} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleToggleActive(emp)}
                      title={emp.active ? 'Archive' : 'Restore'}
                    >
                      {emp.active ? <Archive size={14} /> : <RotateCcw size={14} />}
                      {emp.active ? 'Archive' : 'Restore'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--rose)' }}
                      onClick={() => handleDelete(emp)}
                      title="Delete permanently"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <h2 className="card-title">Edit Employee</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="card-body" style={{ display: 'grid', gap: 14 }}>
              <div className="field-group">
                <label className="field-label">Employee ID</label>
                <input
                  type="text"
                  className="input"
                  value={editing.employeeCode}
                  onChange={(e) => setEditing({ ...editing, employeeCode: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Employee Name</label>
                <input
                  type="text"
                  className="input"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Department</label>
                <input
                  type="text"
                  className="input"
                  value={editing.department}
                  onChange={(e) => setEditing({ ...editing, department: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passcodeModal && (
        <div className="modal-backdrop" onClick={() => setPasscodeModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Set Passcode — {passcodeModal.name}</h2>
                <p className="card-subtitle">
                  Employee uses this passcode with their name to open their personal WingsLog.
                </p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setPasscodeModal(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePasscode} className="card-body" style={{ display: 'grid', gap: 14 }}>
              <div className="field-group">
                <label className="field-label">New Passcode (min 4 characters)</label>
                <input
                  type="password"
                  className="input"
                  minLength={4}
                  value={newPasscode}
                  onChange={(e) => setNewPasscode(e.target.value)}
                  placeholder="Enter new passcode"
                  autoFocus
                  required
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPasscodeModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Passcode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
