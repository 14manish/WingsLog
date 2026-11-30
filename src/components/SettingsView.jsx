import { useState } from 'react';
import { Database, KeyRound, Save } from 'lucide-react';
import { api } from '../api.js';
import { getTodayISO } from '../utils/date.js';

export default function SettingsView({ settings, onSettingsUpdated, onPasswordChanged }) {
  const [officeStartTime, setOfficeStartTime] = useState(settings.officeStartTime || '09:30');
  const [standardHoursPerDay, setStandardHoursPerDay] = useState(
    String(settings.standardHoursPerDay ?? 8)
  );
  const [workingDaysPerWeek, setWorkingDaysPerWeek] = useState(
    String(settings.workingDaysPerWeek ?? 5)
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  async function handleSaveSettings(e) {
    e.preventDefault();
    setFeedback({ type: '', message: '' });
    setSavingSettings(true);
    try {
      const res = await api.updateSettings({
        officeStartTime,
        standardHoursPerDay: Number(standardHoursPerDay),
        workingDaysPerWeek: Number(workingDaysPerWeek),
      });
      onSettingsUpdated(res.settings);
      setFeedback({ type: 'success', message: 'Office settings saved.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setFeedback({ type: '', message: '' });
    setSavingPassword(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      onPasswordChanged();
      setFeedback({ type: 'success', message: 'Manager passcode updated.' });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSeedSample() {
    setFeedback({ type: '', message: '' });
    setSeeding(true);
    try {
      const res = await api.seedSampleWeek(getTodayISO());
      setFeedback({
        type: 'success',
        message: `Loaded ${res.inserted} sample attendance entries for the week starting ${res.monday}.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message });
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18, maxWidth: 760 }}>
      {feedback.message && (
        <div className={`alert ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {feedback.message}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Office Rules & Performance Scoring Settings</h2>
            <p className="card-subtitle">
              Controls Late Arrival detection, Attendance %, Hours Achieved %, and Performance Score
            </p>
          </div>
        </div>
        <form onSubmit={handleSaveSettings} className="card-body" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
            <div className="field-group">
              <label className="field-label">Office Start Time</label>
              <input
                type="time"
                className="input"
                value={officeStartTime}
                onChange={(e) => setOfficeStartTime(e.target.value)}
                required
              />
              <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                Arrivals strictly after this time count as Late
              </span>
            </div>

            <div className="field-group">
              <label className="field-label">Standard Hours / Day</label>
              <input
                type="number"
                step="0.5"
                min="1"
                max="24"
                className="input"
                value={standardHoursPerDay}
                onChange={(e) => setStandardHoursPerDay(e.target.value)}
                required
              />
              <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                Used for expected weekly hours
              </span>
            </div>

            <div className="field-group">
              <label className="field-label">Working Days / Week</label>
              <input
                type="number"
                step="1"
                min="1"
                max="7"
                className="input"
                value={workingDaysPerWeek}
                onChange={(e) => setWorkingDaysPerWeek(e.target.value)}
                required
              />
              <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                Usually 5 (Mon–Fri) or 6 (Mon–Sat)
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={savingSettings}>
              <Save size={15} />
              {savingSettings ? 'Saving...' : 'Save Office Settings'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Manager Portal Passcode</h2>
            <p className="card-subtitle">
              Protect your hosted portal so only authorized managers can view or edit records.
            </p>
          </div>
        </div>
        <form onSubmit={handleChangePassword} className="card-body" style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <div className="field-group">
              <label className="field-label">Current Passcode</label>
              <input
                type="password"
                className="input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Default is admin123"
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">New Passcode</label>
              <input
                type="password"
                className="input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 4 characters"
                minLength={4}
                required
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-secondary" disabled={savingPassword}>
              <KeyRound size={15} />
              {savingPassword ? 'Updating...' : 'Update Passcode'}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Demo / Sample Data</h2>
            <p className="card-subtitle">
              Optionally populate this week with realistic sample logs across all 8 employees to preview reports.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleSeedSample}
            disabled={seeding}
          >
            <Database size={15} />
            {seeding ? 'Loading...' : 'Load Sample Week'}
          </button>
        </div>
      </div>
    </div>
  );
}
