import { useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../api.js';

export default function LoginView({ isDefaultPassword, onSuccess }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(password);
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
      <div className="card" style={{ width: '100%', maxWidth: 420, padding: 28 }}>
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

        {isDefaultPassword && (
          <div className="alert alert-warning" style={{ marginBottom: 16 }}>
            <div>
              <strong>First-time setup:</strong> Default passcode is{' '}
              <code>admin123</code>. You can change it in Settings after signing in.
            </div>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="manager-password">
              Manager Passcode
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="manager-password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter manager passcode"
                autoFocus
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
            <Lock size={16} />
            {loading ? 'Signing in...' : 'Sign In to Portal'}
          </button>
        </form>
      </div>
    </div>
  );
}
