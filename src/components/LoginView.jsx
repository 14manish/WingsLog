import { useEffect, useState } from 'react';
import { Lock, ShieldCheck, User } from 'lucide-react';
import { api } from '../api.js';

export default function LoginView({ isDefaultPassword, onSuccess }) {
  const [mode, setMode] = useState('employee');
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.getLoginEmployees();
        setEmployees(res.employees || []);
        if (res.employees?.length > 0) {
          setEmployeeId(String(res.employees[0].id));
        }
      } catch {
        // Ignore if endpoint temporarily unreachable
      }
    })();
  }, []);

  const selectedEmp = employees.find((e) => String(e.id) === String(employeeId));

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'employee'
          ? await api.employeeLogin(Number(employeeId), password)
          : await api.login(password);
      onSuccess(res);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'linear-gradient(135deg, #eef2ff 0%, #f8fafc 60%, #ecfdf5 100%)',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: 430, padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <img
            src="/wingslog-logo.png"
            alt="WingsLog logo"
            style={{ height: 36, width: 'auto', display: 'block' }}
          />
          <div>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>WingsLog</h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-subtle)' }}>
              Wingspann Attendance & Work Portal
            </p>
          </div>
        </div>

        {/* Role Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: 4,
            background: 'var(--surface-muted)',
            borderRadius: 10,
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${mode === 'employee' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('employee');
              setPassword('');
              setError('');
            }}
          >
            <User size={15} />
            Employee Login
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'manager' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('manager');
              setPassword('');
              setError('');
            }}
          >
            <ShieldCheck size={15} />
            Manager Login
          </button>
        </div>

        {mode === 'manager' && isDefaultPassword && (
          <div className="alert alert-warning" style={{ marginBottom: 16 }}>
            <div>
              <strong>First-time setup:</strong> Default manager passcode is{' '}
              <code>admin123</code>.
            </div>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'employee' && (
            <div className="field-group">
              <label className="field-label" htmlFor="login-employee-select">
                Select Your Name
              </label>
              <select
                id="login-employee-select"
                className="select"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeCode} — {emp.name} ({emp.department || 'General'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="login-password">
              {mode === 'employee' ? 'Your Personal Passcode' : 'Manager Passcode'}
            </label>
            <input
              id="login-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'employee'
                  ? selectedEmp && !selectedEmp.hasCustomPassword
                    ? `Enter passcode (default: ${selectedEmp.employeeCode.toLowerCase()})`
                    : 'Enter your personal passcode'
                  : 'Enter manager passcode'
              }
              autoFocus
              required
            />
            {mode === 'employee' && selectedEmp && !selectedEmp.hasCustomPassword && (
              <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                First time? Default passcode is <code>{selectedEmp.employeeCode.toLowerCase()}</code> (you can change it after signing in).
              </span>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
            <Lock size={16} />
            {loading
              ? 'Signing in...'
              : mode === 'employee'
              ? 'Open My WingsLog'
              : 'Sign In as Manager'}
          </button>
        </form>
      </div>
    </div>
  );
}
